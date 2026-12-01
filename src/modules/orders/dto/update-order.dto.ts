import { PartialType } from '@nestjs/swagger';
import { CreateOrderPaymentDto, CreateOrderShipmentDto } from './create-order.dto';

export class UpdateOrderShipmentDto extends PartialType(CreateOrderShipmentDto) {}

export class UpdateOrderPaymentDto extends PartialType(CreateOrderPaymentDto) {}