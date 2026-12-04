import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import {
  ApiBody,
  ApiOperation,
  ApiTags
} from '@nestjs/swagger';
import { Role } from '../../common/enums/roles.enum';
import { UseRoleAuthToken } from '../../core/auth/decorators/auth.decorator';
import { CustomersService } from './customers.service';
import { CreateCustomerDto } from './dto/create-customer.dto';
import { FindCustomersQueryDto } from './dto/find-customers-query.dto';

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
}
