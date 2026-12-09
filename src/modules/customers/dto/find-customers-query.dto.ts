import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsPositive,
  IsString,
  Max,
  Min,
} from 'class-validator';

const trimQueryString = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() || undefined : value;

export class FindCustomersQueryDto {
  @ApiProperty({ description: 'ID de la empresa cuyos clientes se consultan' })
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  tenant_id!: number;

  @ApiPropertyOptional({
    description: 'Número de página, comenzando en 1',
    default: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({
    description: 'Cantidad de clientes por página, entre 1 y 100',
    default: 24,
    maximum: 100,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @ApiPropertyOptional({
    description:
      'Búsqueda parcial en nombre, correo, documento, nacionalidad, teléfono y domicilio',
  })
  @IsOptional()
  @Transform(trimQueryString)
  @IsString()
  q?: string;

  @ApiPropertyOptional({ description: 'Filtra por nombre, coincidencia parcial' })
  @IsOptional()
  @Transform(trimQueryString)
  @IsString()
  name?: string;

  @ApiPropertyOptional({ description: 'Filtra por correo, coincidencia parcial' })
  @IsOptional()
  @Transform(trimQueryString)
  @IsString()
  email?: string;

  @ApiPropertyOptional({
    description: 'Filtra por documento de identidad, coincidencia parcial',
  })
  @IsOptional()
  @Transform(trimQueryString)
  @IsString()
  identity?: string;

  @ApiPropertyOptional({ description: 'Filtra por edad exacta' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  age?: number;

  @ApiPropertyOptional({ description: 'Edad mínima, inclusive' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  minAge?: number;

  @ApiPropertyOptional({ description: 'Edad máxima, inclusive' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  maxAge?: number;

  @ApiPropertyOptional({
    description: 'Filtra por nacionalidad, coincidencia parcial',
  })
  @IsOptional()
  @Transform(trimQueryString)
  @IsString()
  nationality?: string;

  @ApiPropertyOptional({
    description: 'Filtra por teléfono, coincidencia parcial',
  })
  @IsOptional()
  @Transform(trimQueryString)
  @IsString()
  phone?: string;

  @ApiPropertyOptional({ description: 'Filtra por altura de la calle' })
  @IsOptional()
  @Transform(trimQueryString)
  @IsString()
  streetNumber?: string;

  @ApiPropertyOptional({ description: 'Filtra por nombre de calle' })
  @IsOptional()
  @Transform(trimQueryString)
  @IsString()
  streetName?: string;

  @ApiPropertyOptional({ description: 'Filtra por barrio' })
  @IsOptional()
  @Transform(trimQueryString)
  @IsString()
  neighborhood?: string;

  @ApiPropertyOptional({ description: 'Filtra por ciudad del domicilio' })
  @IsOptional()
  @Transform(trimQueryString)
  @IsString()
  city?: string;

  @ApiPropertyOptional({
    description: 'Filtra por provincia o estado del domicilio',
  })
  @IsOptional()
  @Transform(trimQueryString)
  @IsString()
  province?: string;

  @ApiPropertyOptional({ description: 'Filtra por país del domicilio' })
  @IsOptional()
  @Transform(trimQueryString)
  @IsString()
  country?: string;

  @ApiPropertyOptional({ description: 'Filtra por código postal exacto' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  postalCode?: number;
}
