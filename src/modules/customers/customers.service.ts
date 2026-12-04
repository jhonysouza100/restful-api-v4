import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, Repository } from 'typeorm';
import { hashPassword } from '../../common/utils/bcrypt.util';
import { CompaniesService } from '../../core/company/companies.service';
import { CreateCustomerDto } from './dto/create-customer.dto';
import { FindCustomersQueryDto } from './dto/find-customers-query.dto';
import { UpdateCustomerDto } from './dto/update-customer.dto';
import { Customer } from './entities/customer.entity';

type MySqlDriverError = Error & { code?: string };

@Injectable()
export class CustomersService {
  constructor(
    @InjectRepository(Customer)
    private readonly customersRepository: Repository<Customer>,
    private readonly companiesService: CompaniesService,
  ) {}

  async create(data: CreateCustomerDto) {
    const company = await this.companiesService.findOneByAdmin(data.tenant_id);

    let hashedPassword: string | undefined;
    if (data.password !== undefined) {
      hashedPassword = await hashPassword(data.password);
    }

    const customer = this.customersRepository.create({
      ...data,
      password: hashedPassword,
      company: { id: company.id },
    });

    await this.customersRepository.save(customer);

    throw new HttpException('Customer successfully created', HttpStatus.CREATED);
  }

  async findAll(query: FindCustomersQueryDto) {
    await this.companiesService.findOneByAdmin(query.tenant_id);

    if (
      query.minAge !== undefined &&
      query.maxAge !== undefined &&
      query.minAge > query.maxAge
    ) {
      throw new BadRequestException('minAge no puede ser mayor que maxAge');
    }

    const queryBuilder = this.customersRepository
      .createQueryBuilder('customer')
      .innerJoin('customer.company', 'company')
      .select([
        'customer.id',
        'customer.name',
        'customer.email',
        'customer.picture',
        'customer.identity',
        'customer.age',
        'customer.nationality',
        'customer.phone',
        'customer.address',
        'customer.createdAt',
        'customer.updatedAt',
      ])
      .where('company.id = :tenantId', { tenantId: query.tenant_id })
      .orderBy('customer.createdAt', 'DESC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit);

    if (query.q) {
      const search = `%${query.q}%`;
      queryBuilder.andWhere(
        new Brackets((where) => {
          where
            .where('customer.name LIKE :search')
            .orWhere('customer.email LIKE :search')
            .orWhere('customer.identity LIKE :search')
            .orWhere('customer.nationality LIKE :search')
            .orWhere('customer.phone LIKE :search')
            .orWhere(
              "JSON_UNQUOTE(JSON_EXTRACT(customer.address, '$.streetNumber')) LIKE :search",
            )
            .orWhere(
              "JSON_UNQUOTE(JSON_EXTRACT(customer.address, '$.streetName')) LIKE :search",
            )
            .orWhere(
              "JSON_UNQUOTE(JSON_EXTRACT(customer.address, '$.neighborhood')) LIKE :search",
            )
            .orWhere(
              "JSON_UNQUOTE(JSON_EXTRACT(customer.address, '$.city')) LIKE :search",
            )
            .orWhere(
              "JSON_UNQUOTE(JSON_EXTRACT(customer.address, '$.province')) LIKE :search",
            )
            .orWhere(
              "JSON_UNQUOTE(JSON_EXTRACT(customer.address, '$.country')) LIKE :search",
            )
            .orWhere(
              "JSON_UNQUOTE(JSON_EXTRACT(customer.address, '$.postalCode')) LIKE :search",
            );
        }),
      );
      queryBuilder.setParameter('search', search);
    }

    const textFilters = [
      ['name', 'customer.name'],
      ['email', 'customer.email'],
      ['identity', 'customer.identity'],
      ['nationality', 'customer.nationality'],
      ['phone', 'customer.phone'],
    ] as const;

    for (const [field, column] of textFilters) {
      const value = query[field];
      if (value) {
        queryBuilder.andWhere(`${column} LIKE :${field}`, {
          [field]: `%${value}%`,
        });
      }
    }

    if (query.age !== undefined) {
      queryBuilder.andWhere('customer.age = :age', { age: query.age });
    }
    if (query.minAge !== undefined) {
      queryBuilder.andWhere('customer.age >= :minAge', {
        minAge: query.minAge,
      });
    }
    if (query.maxAge !== undefined) {
      queryBuilder.andWhere('customer.age <= :maxAge', {
        maxAge: query.maxAge,
      });
    }

    const addressFilters = [
      ['streetNumber', '$.streetNumber'],
      ['streetName', '$.streetName'],
      ['neighborhood', '$.neighborhood'],
      ['city', '$.city'],
      ['province', '$.province'],
      ['country', '$.country'],
    ] as const;

    for (const [field, jsonPath] of addressFilters) {
      const value = query[field];
      if (value) {
        queryBuilder.andWhere(
          `JSON_UNQUOTE(JSON_EXTRACT(customer.address, '${jsonPath}')) LIKE :${field}`,
          { [field]: `%${value}%` },
        );
      }
    }

    if (query.postalCode !== undefined) {
      queryBuilder.andWhere(
        "JSON_UNQUOTE(JSON_EXTRACT(customer.address, '$.postalCode')) = :postalCode",
        { postalCode: String(query.postalCode) },
      );
    }

    const [data, total] = await queryBuilder.getManyAndCount();

    const totalPages = Math.ceil(total / query.limit);

    return {
      data,
      count: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages,
        hasNextPage: query.page < totalPages,
        hasPreviousPage: query.page > 1,
      },
    };
  }

  async findOne(id: number, tenant_id: number) {
    await this.companiesService.findOneByAdmin(tenant_id);

    const customer = await this.customersRepository.findOne({
      where: { id, company: { id: tenant_id } },
      relations: { company: true },
    });

    if (!customer) {
      throw new HttpException(
        `Cliente ${id} no encontrado`,
        HttpStatus.NOT_FOUND,
      );
    }

    return customer;
  }

  async update(
    id: number,
    data: UpdateCustomerDto,
    tenant_id: number,
  ) {
    await this.companiesService.findOneByAdmin(tenant_id);

    const customer = await this.customersRepository.findOne({
      where: { id, company: { id: tenant_id } },
    });

    if (!customer) {
      throw new HttpException(
        `Cliente ${id} no encontrado`,
        HttpStatus.NOT_FOUND,
      );
    }

    let hashedPassword: string | undefined;
    if (data.password !== undefined) {
      hashedPassword = await hashPassword(data.password);
    }

    const address =
      data.address !== undefined
        ? { ...customer.address, ...data.address }
        : customer.address;

    await this.customersRepository.update(
      { id, company: { id: tenant_id } },
      {
        ...data,
        password: hashedPassword,
        address,
      },
    );

    throw new HttpException(
      `Cliente ${id} actualizado`,
      HttpStatus.OK,
    );
  }

  async remove(id: number, tenant_id: number) {
    await this.companiesService.findOneByAdmin(tenant_id);

    const customer = await this.customersRepository.findOne({
      where: { id, company: { id: tenant_id } },
    });

    if (!customer) {
      throw new HttpException(
        `Cliente ${id} no encontrado`,
        HttpStatus.NOT_FOUND,
      );
    }

    await this.customersRepository.remove(customer);

    throw new HttpException(
      `Cliente ${id} eliminado`,
      HttpStatus.OK,
    );
  }
}
