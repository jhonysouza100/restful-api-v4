import {
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, QueryFailedError, Raw, Repository } from 'typeorm';
import { AdminEntity } from '../admins/entities/admin.entity';
import { AutenticationContext } from '../auth/auth.context';
import { CreateCompanyDto } from './dtos/create-company.dto';
import {
  UpdateCompanyAdminsDto,
  UpdateCompanyDto,
  UpdateCompanyVerificationDto,
} from './dtos/update-company.dto';
import { CompanyEntity } from './entities/company.entity';

type MySqlDriverError = Error & { code?: string };

@Injectable()
export class CompaniesService {
  constructor(
    @InjectRepository(CompanyEntity)
    private readonly companyRepository: Repository<CompanyEntity>,
    @InjectRepository(AdminEntity)
    private readonly adminRepository: Repository<AdminEntity>,
    private readonly autenticationContext: AutenticationContext,
  ) {}

  /**
   * Busca una empresa por su dominio para resolver el tenant.
   *
   * @param domain Dominio exacto de la empresa.
   * @returns Los datos requeridos para el tenant, o null si no hay coincidencia.
   */
  async findByDomain(domain: string): Promise<CompanyEntity | null> {
    return await this.companyRepository.findOne({
      where: { domain },
      select: ['id', 'email', 'name', 'private_keys', 'domain'],
    });
  }

  /**
   * Busca una empresa por su clave API para resolver el tenant.
   *
   * @param apiKey Clave API presentada por el cliente.
   * @returns Los datos requeridos para el tenant, o null si no hay coincidencia.
   */
  async findByApiKey(apiKey: string): Promise<CompanyEntity | null> {
    return await this.companyRepository.findOne({
      where: {
        access_keys: Raw(
          (alias) =>
            `JSON_UNQUOTE(JSON_EXTRACT(${alias}, '$.x_api_key')) = :apiKey`,
          { apiKey },
        ),
      },
      select: ['id', 'email', 'name', 'private_keys', 'domain'],
    });
  }

  /**
   * Lista todas las empresas del administrador autenticado, incluidas las que
   * aún no están verificadas. El índice de administrador permite filtrar las
   * empresas asociadas y solo se seleccionan los campos públicos requeridos.
   *
   * @returns Compañías con id, imagen, nombre, dominio y correo de contacto.
   */
  async findAllByAdmin(): Promise<
    Array<
      Pick<
        CompanyEntity,
        'id' | 'picture' | 'name' | 'domain' | 'email' | 'verified'
      >
    >
  > {
    return this.companyRepository
      .createQueryBuilder('company')
      .select([
        'company.id',
        'company.picture',
        'company.name',
        'company.domain',
        'company.email',
        'company.verified',
      ])
      .innerJoin('company.admins', 'admin')
      .where('admin.id = :adminId', {
        adminId: this.autenticationContext.getAdminId(),
      })
      .getMany();
  }

  /**
   * Busca una empresa del administrador autenticado por su identificador.
   * La tabla de unión valida que el administrador autenticado tenga acceso.
   *
   * @param id Identificador numérico de la empresa.
   * @returns La entidad completa de la empresa encontrada.
   * @throws NotFoundException si no existe o pertenece a otro administrador.
   */
  async findOneByAdmin(id: number): Promise<CompanyEntity> {
    const company = await this.companyRepository
      .createQueryBuilder('company')
      .innerJoin('company.admins', 'admin')
      .where('company.id = :id', { id })
      .andWhere('admin.id = :adminId', {
        adminId: this.autenticationContext.getAdminId(),
      })
      .getOne();

    if (!company) {
      throw new UnauthorizedException(`Company not found for admin`);
    }

    return company;
  }
 
  /**
   * Busca una empresa del administrador autenticado por su identificador y devuelve
   * @param id Identificador numérico de la empresa.
   * @returns La entidad completa de la empresa encontrada, incluyendo claves privadas.
   * @throws NotFoundException si no existe o pertenece a otro administrador.
   */
  async findOneByAdminWithCredentials(id: number): Promise<CompanyEntity> {
    const company = await this.companyRepository
      .createQueryBuilder('company')
      .innerJoin('company.admins', 'admin')
      .where('company.id = :id', { id })
      .andWhere('admin.id = :adminId', {
        adminId: this.autenticationContext.getAdminId(),
      })
      .addSelect('company.private_keys')
      .getOne();

    if (!company) {
      throw new UnauthorizedException(`Company not found for admin`);
    }

    return company;
  }

  /**
   * Busca una empresa por el identificador de usuario de Mercado Pago.
   *
   * @param userId Identificador del usuario registrado en Mercado Pago.
   * @returns La empresa encontrada, o null si no hay coincidencia.
   */
  async findByMercadopagoUserId(
    userId?: string,
  ): Promise<CompanyEntity | null> {
    return await this.companyRepository.findOne({
      where: {
        access_keys: Raw(
          (alias) =>
            `JSON_UNQUOTE(JSON_EXTRACT(${alias}, '$.mercadopago_user_id')) = :userId`,
          { userId },
        ),
      },
      select: ['id', 'email', 'name', 'private_keys', 'domain'],
    });
  }

  /**
   * Busca una empresa por su identificador para uso interno.
   *
   * @param id Identificador numérico de la empresa.
   * @returns La entidad completa de la empresa encontrada.
   * @throws NotFoundException si no existe.
   */
  async findOneById(id: number): Promise<CompanyEntity> {
    const company = await this.companyRepository.findOne({
      where: { id },
    });
    if (!company) {
      throw new NotFoundException(`Company with ID ${id} not found`);
    }
    return company;
  }

  /**
   * Comprueba los campos únicos enviados y puede excluir la empresa actual.
   *
   * @param data Campos únicos incluidos en la operación.
   * @param excludeId ID de la empresa que se excluye al actualizar.
   * @throws ConflictException cuando otro registro ya usa alguno de los valores.
   */
  private async verifyUnique(
    data: Partial<Pick<CreateCompanyDto, 'name' | 'email' | 'domain'>>,
    excludeId?: number,
  ): Promise<void> {
    const uniqueFields = [
      ['name', data.name, 'nombre'],
      ['email', data.email, 'correo electrónico'],
      ['domain', data.domain, 'dominio'],
    ] as const;

    for (const [field, value, label] of uniqueFields) {
      if (value === undefined || value === null) {
        continue;
      }

      const query = this.companyRepository
        .createQueryBuilder('company')
        .where(`company.${field} = :value`, { value });

      if (excludeId !== undefined) {
        query.andWhere('company.id != :excludeId', { excludeId });
      }

      if (await query.getExists()) {
        throw new ConflictException(`Ya existe una empresa con ese ${label}`);
      }
    }
  }

  /**
   * Traduce colisiones de índices únicos de MySQL a HTTP 409 y propaga cualquier
   * otro error sin ocultarlo.
   *
   * @param error Error producido por la escritura en la base de datos.
   * @throws ConflictException si MySQL reporta ER_DUP_ENTRY.
   * @throws El error original cuando no es una colisión de unicidad.
   */
  private rethrowDuplicateKeyAsConflict(error: unknown): never {
    if (
      error instanceof QueryFailedError &&
      (error.driverError as MySqlDriverError).code === 'ER_DUP_ENTRY'
    ) {
      throw new ConflictException(
        'El nombre, correo o dominio de la empresa ya está registrado',
      );
    }

    throw error;
  }

  /**
   * Crea una empresa y la vincula al administrador de la petición actual.
   *
   * @param data Datos validados de la nueva empresa.
   * @returns La entidad de empresa guardada.
   * @throws HttpException si el nombre o correo se consideran duplicados.
   */
  async create(data: CreateCompanyDto) {
    await this.verifyUnique(data);

    const companyData = {
      ...data,
      admins: [{ id: this.autenticationContext.getAdminId() }],
    };

    try {
      return await this.companyRepository.save(companyData);
    } catch (error: unknown) {
      this.rethrowDuplicateKeyAsConflict(error);
    }
  }

  async updateByAdmin(id: number, data: UpdateCompanyDto): Promise<void> {
    const company = await this.findOneByAdmin(id);
    await this.verifyUnique(data, id);

    Object.assign(company, data);

    try {
      await this.companyRepository.save(company);
    } catch (error: unknown) {
      this.rethrowDuplicateKeyAsConflict(error);
    }

    throw new HttpException(`Datos actualizados con éxito`, HttpStatus.OK);
  }

  async updateVerification(
    id: number,
    data: UpdateCompanyVerificationDto,
  ): Promise<void> {
    const company = await this.findOneById(id);
    company.verified = data.verified;

    await this.companyRepository.save(company);

    throw new HttpException(
      'Estado de verificación actualizado con éxito',
      HttpStatus.OK,
    );
  }

  async updateAdmins(
    id: number,
    data: UpdateCompanyAdminsDto,
  ): Promise<void> {
    const company = await this.findOneById(id);
    const admins = data.adminIds.length
      ? await this.adminRepository.findBy({ id: In(data.adminIds) })
      : [];

    if (admins.length !== data.adminIds.length) {
      throw new NotFoundException('Uno o más administradores no existen');
    }

    company.admins = admins;
    await this.companyRepository.save(company);

    throw new HttpException(
      'Administradores de la empresa actualizados con éxito',
      HttpStatus.OK,
    );
  }
}
