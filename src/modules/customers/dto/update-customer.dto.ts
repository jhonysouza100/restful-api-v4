import { OmitType, PartialType } from '@nestjs/swagger';
import { CreateCustomerDto } from './create-customer.dto';

export class UpdateCustomerDto extends PartialType(
  /**
   * En la actualización lo omitimos del DTO para evitar mover el cliente a otra empresa.
   * Se usa tenant_id por query para validar que la empresa pertenezca al administrador autenticado.
   * Luego se verifica que el cliente tenga ese mismo tenant_id.
   */
  OmitType(CreateCustomerDto, ['tenant_id']),
) {}
