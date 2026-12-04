# restful-api-v4

API REST de e-commerce construida con NestJS, TypeScript, TypeORM y MySQL. Expone operaciones de administración y catálogo, órdenes, integración de pagos con Mercado Pago, envíos con MiCorreo, envío de correos y carga de imágenes.

## Desarrollo local

Requisitos: Node.js compatible con NestJS 11 y MySQL.

```bash
npm ci
npm run start:dev
```

Configura un archivo `.env` en la raíz antes de iniciar la aplicación. La configuración se valida al importar `src/common/config/env.config.ts`; si falta una variable requerida, el proceso falla al arrancar.

| Variable | Uso |
|---|---|
| `PORT` | Puerto HTTP |
| `ALLOWED_ORIGINS` | Lista separada por comas; actualmente no se aplica en CORS |
| `DATABASE_HOST` | Host MySQL |
| `DATABASE_PORT` | Puerto MySQL |
| `DATABASE_NAME` | Base de datos |
| `DATABASE_USERNAME` | Usuario MySQL |
| `DATABASE_PASSWORD` | Contraseña MySQL |
| `SERVER_URL` | URL pública usada para construir la notificación de Mercado Pago |
| `THROTTLER_LIMITER` | Límite del throttler global |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary |
| `CLOUDINARY_API_KEY` | Cloudinary |
| `CLOUDINARY_API_SECRET` | Cloudinary |
| `JWT_SECRET` | Firma y verificación de JWT |
| `SMTP_USER` | Usuario SMTP |
| `SMTP_PASS` | Contraseña SMTP |
| `APP_NAME` | Nombre usado por los correos |
| `NODE_ENV` | `development`, `production` o `test`; opcional, default `development` |

Comandos disponibles:

```bash
npm run build
npm test
npm run test:e2e
```

Actualmente no hay archivos `*.spec.ts` en el workspace, por lo que `npm test` finaliza sin pruebas unitarias ejecutadas.

## Estado general del proyecto

La API sigue una arquitectura modular de NestJS:

- `core/` contiene autenticación, administradores, compañías y resolución de tenant.
- `modules/` agrupa el dominio de clientes, productos, órdenes, pagos, envíos, correos y uploads.
- `TypeORM` administra las entidades y usa una base MySQL.
- Los roles se aplican con decoradores propios sobre controladores y `JWT`.
- Los administradores operan dentro de compañías asociadas mediante `admin_companies`.
- Las rutas públicas identificadas por tenant usan `x-api-key` o el dominio de origen.
- La configuración de entorno se valida con Zod al iniciar la aplicación.
- Swagger documenta la API en `/docs`.

El CRUD administrativo de clientes ya está disponible. Las operaciones buscan o modifican únicamente clientes asociados a una compañía que pertenece al administrador autenticado.

## Runtime

- Prefijo API y versión URI: `/api/v1`.
- Swagger: `/docs`.
- La raíz `GET /api/v1` responde el mensaje de `AppService`.
- Las solicitudes pasan por `ValidationPipe` con `transform`, `whitelist` y `forbidNonWhitelisted`.
- Throttling global: ventana configurada en `src/app.module.ts` (1 segundo) y límite de `THROTTLER_LIMITER`.
- TypeORM carga entidades automáticamente y tiene `synchronize: true` sin condición por entorno. No arrancar sobre una base de producción sin revisar el impacto del esquema.
- El bootstrap configura CORS como `origin: '*'` y `credentials: true`; `ALLOWED_ORIGINS` se valida pero no se utiliza actualmente.

## Autenticación y tenant

Las rutas protegidas con `UseRoleAuthToken` reciben `Authorization: Bearer <JWT>`. El token se obtiene en `POST /api/v1/auth/login` y dura un día. Los roles del sistema son `USER`, `ADMIN` y `ROOT`.

Las rutas con `UseTenantGuard` resuelven la empresa usando, en este orden:

1. `x-api-key`.
2. El header `Origin`, comparado con el dominio guardado de la empresa.

Las compañías tienen una relación muchos-a-muchos con administradores mediante `admin_companies`. Al crear una empresa se vincula al administrador autenticado; productos, clientes y órdenes pertenecen a una empresa. Una empresa puede tener muchas órdenes; la relación usa la columna existente `orders.tenant_id` y restringe eliminar una empresa mientras tenga órdenes. `Customer` incluye documento de identidad, edad, nacionalidad, teléfono y domicilio JSON (`streetNumber` como altura, `streetName`, `neighborhood`, `city`, `province`, `country`). El módulo permite crear, listar, buscar, actualizar y eliminar clientes dentro de una empresa. Una orden puede estar asociada a un cliente y, si se elimina el cliente, la relación se establece en `NULL`; al crearla, el servicio valida que el cliente pertenezca a la misma empresa.

Ejemplo mínimo de creación de orden:

```http
POST /api/v1/orders
Content-Type: application/json
x-api-key: <api-key-de-la-compania>

{
  "customer_id": 42,
  "items": [{ "item_id": 1, "quantity": 1 }],
  "payment": { "method": "Mercadopago" }
}
```

`customer_id` se puede omitir. Si se envía, el servicio valida que el cliente pertenezca a la empresa identificada por el tenant.

## Rutas

Todas las rutas de la tabla están bajo `/api/v1`. La columna de acceso describe los guards/decoradores configurados en el controlador.

| Método | Ruta | Acceso | Función |
|---|---|---|---|
| `POST` | `/auth/login` | Público | Inicia sesión con `username` y contraseña; responde `{ token }`. |
| `GET` | `/auth/verify` | Bearer | Valida el JWT y devuelve su payload. |
| `POST` | `/admins` | Decorador `ROOT` | Crea un administrador. |
| `PATCH` | `/admins/:id` | Decorador `ROOT` | Actualiza un administrador. |
| `GET` | `/companies` | Decorador `ADMIN` | Lista las compañías asociadas al administrador autenticado. |
| `GET` | `/companies/:id` | Decorador `ADMIN` | Consulta una compañía asociada al administrador autenticado. |
| `POST` | `/companies` | Decorador `ADMIN` | Crea una empresa vinculada al administrador autenticado. |
| `PATCH` | `/companies/:id` | Decorador `ADMIN` | Actualiza los campos permitidos de una empresa asociada al administrador; no modifica `verified`. |
| `PATCH` | `/companies/:id/verification` | Decorador `ROOT` | Actualiza solo el estado de verificación; recibe `{ "verified": true }` o `{ "verified": false }`. |
| `PATCH` | `/companies/:id/admins` | Decorador `ADMIN` | Reemplaza la lista de administradores asociados a la empresa. |
| `GET` | `/products` | Público | Lista y filtra productos. |
| `GET` | `/products/:slug` | Tenant | Obtiene un producto por slug. |
| `GET` | `/products/slug/sitemap` | Tenant | Lista slugs e imágenes para sitemap. |
| `POST` | `/products` | Decorador `ADMIN` | Crea un producto; recibe `multipart/form-data` con `product` JSON, `image` y `gallery` opcionales. |
| `POST` | `/products/duplicate` | Bearer | Duplica productos por lista de IDs. |
| `PATCH` | `/products/desactive` | Bearer | Activa/desactiva productos por lista de IDs. |
| `PATCH` | `/products/:id` | Decorador `ADMIN` | Actualiza producto e imágenes mediante `multipart/form-data`. |
| `DELETE` | `/products/:id?tenant_id=:id` | Decorador `ADMIN` | Elimina producto(s) dentro de la empresa indicada. |
| `GET` | `/orders?tenant_id=:id` | Decorador `ADMIN` | Lista órdenes con filtros y paginación. |
| `GET` | `/orders/:id` | Decorador `ADMIN` | Busca una orden por ID e incluye los datos del cliente asociado, excepto su contraseña. |
| `GET` | `/customers?tenant_id=:id&page=1&limit=12` | Decorador `ADMIN` | Lista clientes paginados de una empresa asociada al administrador; nunca incluye contraseñas. |
| `POST` | `/customers` | Decorador `ADMIN` | Crea un cliente para la empresa indicada por `tenant_id`; la contraseña se almacena hasheada. |
| `GET` | `/customers/:id?tenant_id=:id` | Decorador `ADMIN` | Busca un cliente por ID dentro de la empresa indicada. |
| `PATCH` | `/customers/:id?tenant_id=:id` | Decorador `ADMIN` | Actualiza los campos editables de un cliente dentro de la empresa indicada. |
| `DELETE` | `/customers/:id?tenant_id=:id` | Decorador `ADMIN` | Elimina un cliente dentro de la empresa indicada. |
| `POST` | `/orders` | Tenant | Crea orden y preferencia de pago; puede incluir `customer_id`. |
| `POST` | `/orders/admin` | Decorador `ADMIN` | Crea una orden para una empresa indicada por `tenant_id`, previa verificación de pertenencia al administrador autenticado. |
| `POST` | `/orders/free-shipping` | Tenant | Crea orden sin calcular el costo de envío. |
| `PATCH` | `/orders/:id/payment` | Decorador `ADMIN` | Actualiza datos de pago. |
| `PATCH` | `/orders/:id/shipment` | Decorador `ADMIN` | Actualiza datos de envío. |
| `POST` | `/orders/confirm/mercadopago` | Webhook | Procesa notificaciones de pago de Mercado Pago. |
| `POST` | `/payments/mercadopago/preference` | Sin guard en controlador | Crea una preferencia de pago. |
| `POST` | `/shipments/micorreo/rates` | Tenant | Consulta tarifas MiCorreo. |
| `POST` | `/shipments/micorreo/import` | Tenant | Importa un envío a MiCorreo. |
| `GET` | `/shipments/micorreo/agencies` | Tenant | Consulta sucursales por provincia. |
| `POST` | `/emails` | Tenant | Envía email vía `multipart/form-data`. El campo `email` contiene el DTO serializado como JSON; admite hasta 10 adjuntos PDF o imágenes. |

### Contratos específicos

- `GET /products` admite `id`, `q` o `name`, `topic`, `page`, `limit`, `minPrice`, `maxPrice`, `isActive`, `stock` y `tenant_id`.
- La creación, actualización y eliminación individual de productos reciben `tenant_id` como query parameter; el servicio verifica que la empresa esté asociada al administrador autenticado.
- `GET /orders` requiere `tenant_id`, verifica que la empresa pertenezca al administrador autenticado y admite `order_id`, `page`, `limit`, `min_price`, `max_price`, `from`, `to` y `status`. `status` filtra `payment.order_status` usando valores de `PaymentStatusEnum`: `APROBADO`, `PENDIENTE`, `ACREDITADO`, `COMPLETADO` y `CANCELADO`.
- `GET /customers` requiere `tenant_id`, verifica la pertenencia de la empresa al administrador y admite `page`, `limit` (máximo 100), `q`, `name`, `email`, `identity`, `age`, `minAge`, `maxAge`, `nationality`, `phone`, `streetNumber`, `streetName`, `neighborhood`, `city`, `province`, `country` y `postalCode`.
- `POST /customers` recibe `tenant_id` en el cuerpo y verifica que la empresa pertenezca al administrador autenticado.
- `GET`, `PATCH` y `DELETE /customers/:id` reciben `tenant_id` como query parameter. El tenant identifica el contexto de la operación y no forma parte del DTO de actualización.
- `UpdateCustomerDto` reutiliza los campos editables de `CreateCustomerDto` y excluye `tenant_id`. Las contraseñas enviadas en una actualización se vuelven a hashear.
- `Order.tenant_id` es la columna de unión de la relación `Order.company`; las altas usan el tenant del contexto validado y las actualizaciones por ID comprueban que la empresa propietaria pertenezca al administrador.
- La orden no tiene una columna de estado general. El estado de negocio asociado al pago se guarda en `payment.order_status`; `payment.status` y `payment.status_detail` conservan los datos reportados por Mercado Pago. El historial de envío se guarda en `shipment.deliveryStatus` como una lista de objetos `{ "date": "...", "status": "..." }`.
- `shipment.deliveryStatus[].status` usa `ShipmentStatusEnum`: `pending`, `preparing`, `ready_pickup`, `shipped`, `in_transit`, `out_delivery`, `delivered`, `failed_attempt`, `returned` y `cancelled`.
- En `POST /orders`, el tenant se obtiene mediante `UseTenantGuard`; su DTO no recibe `tenant_id`. En `POST /orders/admin`, `CreateOrderAdminDto.tenant_id` es obligatorio y el servicio verifica que la empresa esté asociada al administrador autenticado antes de establecer el contexto y procesar la orden.
- `POST /orders/free-shipping` sigue siendo exclusivo del flujo identificado por tenant; no hay una ruta equivalente para administradores.
- `POST /orders/confirm/mercadopago` utiliza la URL pública `${SERVER_URL}/api/v1/orders/confirm/mercadopago` como `notification_url`.
- Los DTOs y la documentación de campos están disponibles en Swagger (`/docs`).

## Integraciones y persistencia

- **MySQL / TypeORM:** entidades registradas mediante `autoLoadEntities`. No hay un ejecutor de migraciones configurado en los scripts del paquete.
- **Mercado Pago:** preferencia de pago y webhook de órdenes.
- **MiCorreo:** cotización de tarifas, importación de envíos y sucursales.
- **Cloudinary:** las imágenes se gestionan desde el flujo de productos; no hay controlador independiente de uploads.
- **SMTP/Nodemailer:** correos desde el módulo de emails y notificaciones de órdenes.

La relación de administradores y compañías se implementa con la tabla muchos-a-muchos `admin_companies`. No hay un ejecutor de migraciones configurado y el archivo SQL de migración de compañías mencionado anteriormente no está presente en el árbol actual. El workspace contiene un script local para trasladar el antiguo estado de orden a `payment.order_status`, pero `*.sql` está ignorado por Git; por lo tanto, no está versionado ni garantizado en un despliegue. Cualquier migración de datos debe aplicarse antes de que `synchronize: true` altere el esquema.

## Validación de contexto

Las operaciones web usan el tenant validado por TenantGuard; las administrativas verifican la empresa del administrador antes de establecer el contexto y crear la orden.

## Limitaciones conocidas

- Los estados de pago y envío están dentro de columnas JSON; los filtros de órdenes extraen esos campos con funciones JSON de MySQL.
- No hay pruebas unitarias ni e2e versionadas actualmente; tampoco existen pruebas específicas para los nuevos flujos de clientes.
- El controlador de preferencia de pago no declara guard de autenticación. Su contrato incluye información de empresa y una clave privada, por lo que no debe exponerse directamente a clientes no confiables. (Es un webhook que lo utiliza Mercadopago).
- CORS no usa `ALLOWED_ORIGINS`, y `synchronize` permanece habilitado en producción salvo que el despliegue cambie la configuración.

## Estructura principal

```text
src/
├── common/                 # Configuración, DTO helpers, guards y utilidades
├── core/
│   ├── auth/               # Login, JWT y autorización
│   ├── admins/             # Administradores
│   ├── company/            # Empresas, contexto y asociaciones
│   └── tenant/             # Resolución de empresa por request
└── modules/
    ├── customers/          # Entidad, filtros y CRUD administrativo
    ├── products/           # Catálogo e imágenes
    ├── orders/             # Órdenes, estados y webhooks
    ├── payments/           # Mercado Pago
    ├── shipments/          # MiCorreo
    ├── emails/             # SMTP Nodemailer
    └── uploads/            # Cloudinary
```