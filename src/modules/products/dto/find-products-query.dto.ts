import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Max,
  Min,
} from 'class-validator';

const toBoolean = ({ value }: { value: unknown }) => {
  if (value === 'true' || value === true) return true;
  if (value === 'false' || value === false) return false;
  return value;
};

export class FindProductsQueryDto {
  @ApiPropertyOptional({ description: 'Filtra por empresa en operaciones administrativas' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @IsPositive()
  tenant_id?: number;

  @ApiPropertyOptional({ description: 'Identificador del producto' })
  @IsOptional()
  @Type(() => Number)
  @IsPositive()
  @IsNumber()
  id?: number;
  
  @ApiPropertyOptional({ description: 'Texto de búsqueda por términos' })
  @IsOptional()
  @IsString()
  q?: string;

  @ApiPropertyOptional({ description: 'Alias de q para buscar por nombre' })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({ description: 'Parametro para clasificar busquedas' })
  @IsOptional()
  @IsString()
  topic?: string;

  @ApiPropertyOptional({ 
    description: 'Número de página, comenzando en 1',
    default: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  page: number;

  @ApiPropertyOptional({ 
    description: 'Número de elementos por página, entre 1 y 100',
    default: 20, 
    maximum: 100
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(100)
  limit: number;

  @ApiPropertyOptional({ description: 'Precio mínimo del producto' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  minPrice?: number;

  @ApiPropertyOptional({ description: 'Precio máximo del producto' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  maxPrice?: number;

  @ApiPropertyOptional({ description: 'Indica si el producto está activo' })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({ description: 'true para productos con stock' })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  stock?: boolean;
}
