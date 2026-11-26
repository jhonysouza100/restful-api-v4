import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBody, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { Role } from '../../common/enums/roles.enum';
import { UseRoleAuthToken } from '../auth/decorators/auth.decorator';
import { CompaniesService } from './companies.service';
import { CreateCompanyDto } from './dtos/create-company.dto';
import {
  UpdateCompanyAdminsDto,
  UpdateCompanyDto,
  UpdateCompanyVerificationDto,
} from './dtos/update-company.dto';

@ApiTags('Companies')
@Controller('companies')
export class CompaniesController {
  constructor(private readonly companiesService: CompaniesService) {}

  @Get()
  @UseRoleAuthToken(Role.ADMIN)
  @ApiOperation({
    summary: 'Listar empresas del administrador',
    description:
      'Retorna las empresas asociadas al administrador autenticado con sus datos públicos.',
  })
  async findByAdmin() {
    try {
      return this.companiesService.findAllByAdmin();
    } catch (error: any) {
      return error.message;
    }
  }

  @Get(':id')
  @UseRoleAuthToken(Role.ADMIN)
  @ApiOperation({
    summary: 'Consultar empresa por ID',
    description:
      'Retorna los datos públicos de una empresa asociada al administrador autenticado.',
  })
  @ApiParam({
    name: 'id',
    type: Number,
    description: 'Identificador numérico de la empresa.',
    example: 1,
  })
  async findOneByAdmin(@Param('id', ParseIntPipe) id: number) {
    try {
      return this.companiesService.findOneByAdmin(id);
    } catch (error: any) {
      return error.message;
    }
  }

  @Post()
  @UseRoleAuthToken(Role.ADMIN)
  @ApiOperation({
    summary: 'Crear empresa',
    description: 'Crea una nueva empresa con la información proporcionada.',
  })
  @ApiBody({
    type: CreateCompanyDto,
    description: 'Datos necesarios para crear una empresa.',
  })
  async create(@Body() createCompanyDto: CreateCompanyDto) {
    try {
      return this.companiesService.create(createCompanyDto);
    } catch (error: any) {
      return error.message;
    }
  }

  @Patch(':id')
  @UseRoleAuthToken(Role.ADMIN)
  @ApiOperation({
    summary: 'Actualizar empresa',
    description:
      'Actualiza los datos de una empresa asociada al administrador autenticado, excepto su estado de verificación.',
  })
  @ApiParam({
    name: 'id',
    type: Number,
    description: 'Identificador numérico del empresa.',
    example: 1,
  })
  @ApiBody({
    type: UpdateCompanyDto,
    description: 'Datos de la empresa, sin incluir su estado de verificación.',
  })
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateCompanyDto: UpdateCompanyDto,
  ) {
    try {
      return this.companiesService.updateByAdmin(id, updateCompanyDto);
    } catch (error: any) {
      return error.message;
    }
  }

  @Patch(':id/verification')
  @UseRoleAuthToken(Role.ROOT)
  @ApiOperation({
    summary: 'Actualizar verificación de empresa',
    description: 'Actualiza únicamente el estado de verificación de la empresa.',
  })
  @ApiParam({
    name: 'id',
    type: Number,
    description: 'Identificador numérico de la empresa.',
    example: 1,
  })
  @ApiBody({
    type: UpdateCompanyVerificationDto,
    description: 'Nuevo estado de verificación.',
  })
  async updateVerification(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateCompanyVerificationDto: UpdateCompanyVerificationDto,
  ) {
    try {
      return this.companiesService.updateVerification(
        id,
        updateCompanyVerificationDto,
      );
    } catch (error: any) {
      return error.message;
    }
  }

  @Patch(':id/admins')
  @UseRoleAuthToken(Role.ADMIN)
  @ApiOperation({
    summary: 'Actualizar administradores de empresa',
    description:
      'Reemplaza la lista de administradores asociados a la empresa.',
  })
  @ApiParam({
    name: 'id',
    type: Number,
    description: 'Identificador numérico de la empresa.',
    example: 1,
  })
  @ApiBody({
    type: UpdateCompanyAdminsDto,
    description: 'IDs de administradores que tendrán acceso a la empresa.',
  })
  async updateAdmins(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateCompanyAdminsDto: UpdateCompanyAdminsDto,
  ) {
    try {
      return this.companiesService.updateAdmins(id, updateCompanyAdminsDto);
    } catch (error: any) {
      return error.message;
    }
  }
}
