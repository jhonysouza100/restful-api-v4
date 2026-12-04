import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsEmail,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class CreateCustomerAddressDto {
  @ApiPropertyOptional({ example: '1234', description: 'Altura de la calle' })
  @IsString()
  @IsOptional()
  @MaxLength(20)
  streetNumber?: string;

  @ApiPropertyOptional({
    example: 'Av. Corrientes',
    description: 'Nombre de la calle',
  })
  @IsString()
  @IsOptional()
  @MaxLength(255)
  streetName?: string;

  @ApiPropertyOptional({ example: 'Centro', description: 'Nombre del barrio' })
  @IsString()
  @IsOptional()
  @MaxLength(255)
  neighborhood?: string;

  @ApiPropertyOptional({
    example: 'Buenos Aires',
    description: 'Nombre de la ciudad',
  })
  @IsString()
  @IsOptional()
  @MaxLength(255)
  city?: string;

  @ApiPropertyOptional({
    example: 'Buenos Aires',
    description: 'Nombre del la provincia/estado',
  })
  @IsString()
  @IsOptional()
  @MaxLength(255)
  province?: string;

  @ApiPropertyOptional({ example: 'Argentina', description: 'Nombre del pais' })
  @IsString()
  @IsOptional()
  @MaxLength(255)
  country?: string;

  @ApiPropertyOptional({ example: 1040, description: 'Codigo postal' })
  @Type(() => Number)
  @IsOptional()
  @IsInt()
  @Min(0)
  postalCode?: number;
}

export class CreateCustomerDto {
  @ApiProperty({
    description: 'Identificador de una empresa asociada al cliente',
    example: 1,
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  tenant_id!: number;

  @ApiProperty({ example: 'Juan Pérez', description: 'Nombre del cliente' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name!: string;

  @ApiPropertyOptional({
    example: 'juan.perez@example.com',
    description: 'Correo del cliente',
  })
  @IsOptional()
  @IsEmail()
  @MaxLength(255)
  email?: string;

  @ApiPropertyOptional({
    example: 'MiPasswordSeguro123',
    minLength: 8,
    maxLength: 72,
  })
  @IsString()
  @IsOptional()
  @MinLength(8)
  @MaxLength(72)
  password?: string;

  @ApiPropertyOptional({
    example: 'https://example.com/picture.jpg',
    description: 'Foto del perfil del cliente',
  })
  @IsOptional()
  @IsString()
  @MaxLength(510)
  picture?: string;

  @ApiPropertyOptional({
    example: '30123456',
    description: 'Numero de identidad del cliente',
  })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  identity?: string;

  @ApiPropertyOptional({
    example: 30,
    minimum: 0,
    description: 'Edad del cliente',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(150)
  age?: number;

  @ApiPropertyOptional({
    example: 'Argentina',
    description: 'Nacionalidad del cliente',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  nationality?: string;

  @ApiPropertyOptional({
    example: '+5491112345678',
    description: 'Telefono del cliente',
  })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;

  @ApiPropertyOptional({ type: CreateCustomerAddressDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => CreateCustomerAddressDto)
  address?: CreateCustomerAddressDto;
}
