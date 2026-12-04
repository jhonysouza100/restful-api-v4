import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBody,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags
} from '@nestjs/swagger';
import { Role } from '../../common/enums/roles.enum';
import { UseRoleAuthToken } from '../../core/auth/decorators/auth.decorator';
import { CustomersService } from './customers.service';
import { CreateCustomerDto } from './dto/create-customer.dto';
import { FindCustomersQueryDto } from './dto/find-customers-query.dto';
import { UpdateCustomerDto } from './dto/update-customer.dto';

@ApiTags('Customers')
@Controller('customers')
export class CustomersController {
  constructor(private readonly customersService: CustomersService) {}

  @Post()
  @UseRoleAuthToken(Role.ADMIN)
  @ApiOperation({
    summary: 'Crear un cliente para una empresa',
    description:
      'Requiere un administrador autenticado. tenant_id debe identificar una empresa asociada al administrador.',
  })
  @ApiBody({ type: CreateCustomerDto })
  create(@Body() data: CreateCustomerDto) {
    try {
      return this.customersService.create(data);
    } catch (error: any) {
      return error.message;
    }
  }

  @Get()
  @UseRoleAuthToken(Role.ADMIN)
  @ApiOperation({
    summary: 'Listar clientes de una empresa',
    description:
      'Devuelve una página de clientes de una empresa asociada al administrador autenticado. No incluye contraseñas.',
  })
  findAll(@Query() query: FindCustomersQueryDto) {
    try {
      return this.customersService.findAll(query);
    } catch (error: any) {
      return error.message;
    }
  }

  @Get(':id')
  @UseRoleAuthToken(Role.ADMIN)
  @ApiOperation({
    summary: 'Buscar un cliente por su ID',
  })
  @ApiParam({
    name: 'id',
    type: Number,
    description: 'Identificador unico del cliente.',
  })
  @ApiQuery({
    name: 'tenant_id',
    type: Number,
    required: true,
    description: 'ID de la empresa propietaria del cliente.',
  })
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @Query('tenant_id', ParseIntPipe) tenant_id: number,
  ) {
    return this.customersService.findOne(id, tenant_id);
  }

  @Patch(':id')
  @UseRoleAuthToken(Role.ADMIN)
  @ApiOperation({
    summary: 'Actualizar un cliente',
  })
  @ApiParam({
    name: 'id',
    type: Number,
    description: 'Identificador unico del cliente.',
  })
  @ApiQuery({
    name: 'tenant_id',
    type: Number,
    required: true,
    description: 'ID de la empresa propietaria del cliente.',
  })
  @ApiBody({ type: UpdateCustomerDto })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Query('tenant_id', ParseIntPipe) tenant_id: number,
    @Body() data: UpdateCustomerDto,
  ) {
    return this.customersService.update(id, data, tenant_id);
  }

  @Delete(':id')
  @UseRoleAuthToken(Role.ADMIN)
  @ApiOperation({
    summary: 'Eliminar un cliente',
  })
  @ApiParam({
    name: 'id',
    type: Number,
    description: 'Identificador unico del cliente.',
  })
  @ApiQuery({
    name: 'tenant_id',
    type: Number,
    required: true,
    description: 'ID de la empresa propietaria del cliente.',
  })
  remove(
    @Param('id', ParseIntPipe) id: number,
    @Query('tenant_id', ParseIntPipe) tenant_id: number,
  ) {
    return this.customersService.remove(id, tenant_id);
  }
}
