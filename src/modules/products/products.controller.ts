import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Injectable,
  Param,
  ParseIntPipe,
  Patch,
  PipeTransform,
  Post,
  Query,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import {
  ApiBody,
  ApiConsumes,
  ApiExtraModels,
  ApiHeader,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
  getSchemaPath,
} from '@nestjs/swagger';
import { Role } from '../../common/enums/roles.enum';
import { UseRoleAuthToken } from '../../core/auth/decorators/auth.decorator';
import { UseTenantGuard } from '../../core/tenant/decorators/tenant.decorator';
import { CreateProductDto } from './dto/create-product.dto';
import { DuplicateProductsDto } from './dto/duplicate-products.dto';
import { FindProductsQueryDto } from './dto/find-products-query.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { ProductsService } from './products.service';

@Injectable()
class ParseJSONPipe implements PipeTransform {
  transform(value: unknown) {
    if (value === null || value === undefined) {
      return {};
    }

    if (typeof value === 'object') {
      return value;
    }

    if (typeof value === 'string') {
      try {
        return JSON.parse(value);
      } catch {
        throw new BadRequestException('Invalid JSON format');
      }
    }

    throw new BadRequestException('Invalid JSON format');
  }
}

@ApiTags('Products')
@Controller('products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Post()
  @UseRoleAuthToken(Role.ADMIN)
  @ApiOperation({
    summary: 'Crear producto',
    description:
      'Permite a un administrador crear un producto para una de sus empresas.',
  })
  @ApiQuery({
    name: 'tenant_id',
    type: Number,
    required: true,
    description: 'ID de la empresa propietaria del producto.',
  })
  @ApiConsumes('multipart/form-data')
  /**
   * Si quieres que Swagger muestre la estructura del DTO,
   * product debe referenciarse con $ref: getSchemaPath(CreateProductDto) y
   * debes usar @ApiExtraModels(CreateProductDto) para que el modelo se incluya en la documentación.
   */
  @ApiExtraModels(CreateProductDto)
  @ApiBody({
    description: 'Datos necesarios para crear un nuevo producto.',
    schema: {
      type: 'object',
      properties: {
        product: {
          $ref: getSchemaPath(CreateProductDto),
        },
        image: {
          type: 'string',
          format: 'binary',
          description: 'Imagen principal opcional.',
        },
        gallery: {
          type: 'array',
          description: 'Imágenes adicionales opcionales del producto.',
          items: { type: 'string', format: 'binary' },
        },
      },
      required: ['product'],
    },
  })
  @UseInterceptors(
    FileFieldsInterceptor([
      { name: 'image', maxCount: 1 },
      { name: 'gallery', maxCount: 20 },
    ]),
  )
  create(
    @Query('tenant_id', ParseIntPipe) tenant_id: number,
    @Body('product', ParseJSONPipe) createProductDto: CreateProductDto,
    @UploadedFiles()
    files: {
      image?: Express.Multer.File[];
      gallery?: Express.Multer.File[];
    },
  ) {
    try {
      return this.productsService.create(
        createProductDto,
        tenant_id,
        files,
      );
    } catch (error: any) {
      return error.message;
    }
  }

  @Post('duplicate')
  @UseRoleAuthToken()
  @ApiOperation({
    summary: 'Duplicar productos',
    description:
      'Duplica los productos indicados por sus IDs dentro del Array de IDs.',
  })
  duplicate(@Body() duplicateProductsDto: DuplicateProductsDto) {
    try {
      return this.productsService.duplicate(duplicateProductsDto.ids);
    } catch (error: any) {
      return error.message;
    }
  }

  @Patch('desactive')
  @UseRoleAuthToken()
  @ApiOperation({
    summary: 'Activar/Desactivar productos',
    description:
      'Cambia el estado de los productos indicados dentro del Array de IDs.',
  })
  desactive(@Body() desactiveProductsDto: DuplicateProductsDto) {
    try {
      return this.productsService.desactive(desactiveProductsDto.ids);
    } catch (error: any) {
      return error.message;
    }
  }

  @Get()
  @ApiOperation({
    summary: 'Obtener productos',
    description:
      'Permite obtener una lista de productos con filtros opcionales.',
  })
  findAll(@Query() query: FindProductsQueryDto) {
    try {
      return this.productsService.findAll(query);
    } catch (error: any) {
      return error.message;
    }
  }

  @Get(':slug')
  @UseTenantGuard()
  @ApiHeader({
    name: 'x-api-key',
    description: 'API Key (optional if using domain)',
    required: false,
  })
  @ApiOperation({
    summary: 'Obtener producto por slug',
    description: 'Permite obtener un producto específico por su slug.',
  })
  @ApiParam({
    name: 'slug',
    description: 'Slug del producto a buscar.',
    example: 'laptop',
  })
  findBySlug(@Param('slug') slug: string) {
    try {
      return this.productsService.findBySlug(slug);
    } catch (error: any) {
      return error.message;
    }
  }

  @Get('/slug/sitemap')
  @UseTenantGuard()
  @ApiHeader({
    name: 'x-api-key',
    description: 'API Key (optional if using domain)',
    required: false,
  })
  @ApiOperation({
    summary: 'Obtener todos los slugs de productos',
    description:
      'Obtiene todos los productos disponibles por sus slugs para generar el mapa del sitio.',
  })
  getSitemapBySlug() {
    try {
      return this.productsService.getSitemapBySlug();
    } catch (error: any) {
      return error.message;
    }
  }

  @Patch(':id')
  @UseRoleAuthToken(Role.ADMIN)
  @ApiOperation({
    summary: 'Actualizar producto',
    description: 'Actualiza un producto perteneciente a la empresa indicada.',
  })
  @ApiQuery({
    name: 'tenant_id',
    type: Number,
    required: true,
    description: 'ID de la empresa propietaria del producto.',
  })
  @ApiParam({
    name: 'id',
    description: 'Identificador único del producto a actualizar.',
  })
  @ApiConsumes('multipart/form-data')
  /**
   * Si quieres que Swagger muestre la estructura del DTO,
   * product debe referenciarse con $ref: getSchemaPath(UpdateProductDto) y
   * debes usar @ApiExtraModels(UpdateProductDto) para que el modelo se incluya en la documentación.
   */
  @ApiExtraModels(UpdateProductDto)
  @ApiBody({
    description: 'Datos requeridos para actualizar un producto.',
    schema: {
      type: 'object',
      properties: {
        product: {
          $ref: getSchemaPath(UpdateProductDto),
        },
        image: {
          type: 'string',
          format: 'binary',
          description: 'Nueva imagen principal opcional.',
        },
        gallery: {
          type: 'array',
          description: 'Imágenes adicionales nuevas opcionales del producto.',
          items: { type: 'string', format: 'binary' },
        },
      },
      required: ['product'],
    },
  })
  @UseInterceptors(
    FileFieldsInterceptor([
      { name: 'image', maxCount: 1 },
      { name: 'gallery', maxCount: 20 },
    ]),
  )
  update(
    @Param('id', ParseIntPipe) id: number,
    @Query('tenant_id', ParseIntPipe) tenant_id: number,
    @Body('product', ParseJSONPipe) updateproductDto: UpdateProductDto,
    @UploadedFiles()
    files: {
      image?: Express.Multer.File[];
      gallery?: Express.Multer.File[];
    },
  ) {
    try {
      return this.productsService.update(
        id,
        updateproductDto,
        tenant_id,
        files,
      );
    } catch (error: any) {
      return error.message;
    }
  }

  @Delete(':id')
  @UseRoleAuthToken(Role.ADMIN)
  @ApiOperation({
    summary: 'Eliminar productos',
    description: 'Elimina productos pertenecientes a la empresa indicada.',
  })
  @ApiQuery({
    name: 'tenant_id',
    type: Number,
    required: true,
    description: 'ID de la empresa propietaria de los productos.',
  })
  @ApiParam({
    name: 'id',
    description: 'Identificador único de los productos a eliminar. [1,2,3]',
  })
  remove(
    @Param('id') id: string,
    @Query('tenant_id', ParseIntPipe) tenant_id: number,
  ) {
    try {
      return this.productsService.remove(id, tenant_id);
    } catch (error: any) {
      return error.message;
    }
  }
}
