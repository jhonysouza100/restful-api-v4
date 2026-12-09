import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsNumber,
  IsOptional,
  IsPositive,
  Max,
  Min,
} from 'class-validator';
import { PaymentStatusEnum } from '../../payments/enum/payment-status.enum';

export class FindOrdersQueryDto {
  @ApiProperty({ description: 'ID de la empresa propietaria de las órdenes' })
  @Type(() => Number)
  @IsNumber()
  @IsPositive()
  tenant_id!: number;

  @ApiPropertyOptional({ description: 'Identificador de la orden' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @IsPositive()
  order_id?: number;

  @ApiPropertyOptional({
    description: 'Número de página, comenzando en 1',
    default: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({
    description: 'Cantidad de órdenes por página, entre 1 y 100',
    default: 24,
    maximum: 100,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number;

  @ApiPropertyOptional({ description: 'Precio total mínimo de la orden' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  min_price?: number;

  @ApiPropertyOptional({ description: 'Precio total máximo de la orden' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  max_price?: number;

  @ApiPropertyOptional({ description: 'Fecha inicial inclusiva en formato ISO 8601' })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({ description: 'Fecha final inclusiva en formato ISO 8601' })
  @IsOptional()
  @IsDateString()
  to?: string;

  @ApiPropertyOptional({
    description: 'Estado de la orden asociado al pago',
    enum: PaymentStatusEnum,
  })
  @IsOptional()
  @IsEnum(PaymentStatusEnum)
  status?: PaymentStatusEnum;
}
