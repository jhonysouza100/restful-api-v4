import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, FindOptionsWhere, LessThanOrEqual, MoreThanOrEqual, Raw, Repository } from 'typeorm';
import { env } from '../../common/config/env.config';
import { CompaniesService } from '../../core/company/companies.service';
import { TenantContext } from '../../core/tenant/tenant.context';
import { Customer } from '../customers/entities/customer.entity';
import { SendEmailDto } from '../emails/dtos/send-mail.dto';
import { EmailsService } from '../emails/emails.service';
import {
  CreateOrderAdminDto,
  CreateOrderDto,
  CreateOrderShipmentDto,
} from '../orders/dto/create-order.dto';
import { Order } from '../orders/entities/order.entity';
import { OrderItemInterface } from '../orders/interfaces/order-item.interface';
import { CreateMercadopagoPreferenceDto } from '../payments/dto/create-mercadopago-preference.dto';
import { MercadopagoWebhookAction } from '../payments/enum/mercadopago-webhook-action.enum';
import { PaymentStatusEnum } from '../payments/enum/payment-status.enum';
import { MercadoPagoPaymentStatusDetailEnum } from '../payments/interfaces/mercadopago-payment.interface';
import { MercadopagoPreferenceCreatedPayload } from '../payments/interfaces/mercadopago-preference-created.interface';
import { MercadopagoWebhookPayload } from '../payments/interfaces/mercadopago-webhook.interface';
import { PaymentsService } from '../payments/payments.service';
import { ProductCategoryEnum } from '../products/enums/products.enum';
import { ProductsService } from '../products/products.service';
import { ImportMiCorreoShipmentDto } from '../shipments/dto/import-micorreo-shipment.dto';
import { AgencyIconEnum } from '../shipments/enum/agency-icon.enum';
import { ShipmentStatusEnum } from '../shipments/enum/delivery-status.enum';
import { ShipmentsService } from '../shipments/shipments.service';
import { FindOrdersQueryDto } from './dto/find-orders-query.dto';
import {
  UpdateOrderPaymentDto,
  UpdateOrderShipmentDto,
} from './dto/update-order.dto';
import { OrderTopicEnum } from './enum/order-topic.enum';
import { OrderInterface } from './interfaces/order.interface';

@Injectable()
export class OrdersService {
  constructor(
    @InjectRepository(Order) private readonly ordersRepo: Repository<Order>,
    @InjectRepository(Customer)
    private readonly customersRepo: Repository<Customer>,
    private readonly productsService: ProductsService,
    private readonly paymentsService: PaymentsService,
    private readonly tenantContext: TenantContext,
    private readonly companyService: CompaniesService,
    private readonly shipmentService: ShipmentsService,
    private readonly emailsService: EmailsService
  ) { }

  async findOrders(query: FindOrdersQueryDto) {
    /**
     * Ejemplos:
     * GET /orders?page=1&limit=12&from=2026-09-01&to=2026-09-14&status=ACREDITADO
     * GET /orders?page=1&limit=12&min_price=1000
     * GET /orders?page=1&limit=12&max_price=5000
     * GET /orders?page=1&limit=12&min_price=1000&max_price=5000
     */
    await this.companyService.findOneByAdmin(query.tenant_id);

    const where: FindOptionsWhere<Order> = {};

    where.tenant_id = query.tenant_id;

    if (query.order_id !== undefined) where.id = query.order_id;
    if (query.status !== undefined) {
      where.payment = Raw(
        (column) => `JSON_UNQUOTE(JSON_EXTRACT(${column}, '$.order_status')) = :paymentStatus`,
        { paymentStatus: query.status },
      );
    }

    if (
      query.min_price !== undefined &&
      query.max_price !== undefined &&
      query.min_price > query.max_price
    ) {
      throw new HttpException(
        'El precio mínimo no puede ser mayor que el precio máximo',
        HttpStatus.BAD_REQUEST,
      );
    }

    if (query.min_price !== undefined && query.max_price !== undefined) {
      where.total = Between(query.min_price, query.max_price);
    } else if (query.min_price !== undefined) {
      where.total = MoreThanOrEqual(query.min_price);
    } else if (query.max_price !== undefined) {
      where.total = LessThanOrEqual(query.max_price);
    }

    const from = query.from ? new Date(query.from) : undefined;
    const to = query.to ? new Date(query.to) : undefined;

    if (from && to) {
      if (query.to?.length === 10) to.setHours(23, 59, 59, 999);
      where.createdAt = Between(from, to);
    } else if (from) {
      where.createdAt = MoreThanOrEqual(from);
    } else if (to) {
      if (query.to?.length === 10) to.setHours(23, 59, 59, 999);
      where.createdAt = LessThanOrEqual(to);
    }

    const page = query.page ?? 1;
    const limit = query.limit ?? 24;

    const [data, total] = await this.ordersRepo.findAndCount({
      where,
      relations: { customer: true },
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    const totalPages = Math.ceil(total / limit);

    return {
      data,
      count: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    };
  }

  async findOrderById(id: number): Promise<Order> {
    const order = await this.ordersRepo.findOne({
      where: { id },
      relations: { customer: true },
    });

    if (!order) {
      throw new HttpException('Orden no encontrada', HttpStatus.NOT_FOUND);
    }

    await this.companyService.findOneByAdmin(order.tenant_id);
    return order;
  }

  async updateOrderShipment(id: number, data: UpdateOrderShipmentDto) {
    return this.updateOrderInTransaction(id, data, (order) => {
      order.shipment = {
        ...order.shipment,
        ...data,
      } as Order['shipment'];
    }, true);
  }

  async updateOrderPayment(id: number, data: UpdateOrderPaymentDto) {
    return this.updateOrderInTransaction(id, data, (order) => {
      order.payment = {
        ...order.payment,
        ...data,
      } as Order['payment'];
    }, false);
  }

  async createOrder(data: CreateOrderDto) {
    return this.createOrderInternal(data, true);
  }

  async createOrderForAdmin(data: CreateOrderAdminDto) {
    const company = await this.companyService.findOneByAdminWithCredentials(
      data.tenant_id,
    );
    /**
     * La consulta carga las credenciales privadas solo para este flujo.
     */
    this.tenantContext.setCompanyData(company);

    return this.createOrderInternal(data, false);
  }

  async createFreeShippingOrder(data: CreateOrderDto) {
    return this.createOrderInternal(data, false);
  }

  // Webhooks de confirmacion de pago
  async confirmMercadopagoPayment(payload: MercadopagoWebhookPayload) {
    // console.log("payload: ", payload)
    /** Lo que se recibe si el pago fue creado exitosamente: En este caso, el pago fue creado exitosamente, por lo que el ID que se recibe en data.id corresponde al ID del pago. Con ese ID, puedes hacer un GET a https://api.mercadolibre.com/v1/payments/{id} Header Authorization: Bearer {token} para obtener toda la información sobre ese pago. (Lease ref 1).
     {
        action: 'payment.created', 'payment.updated'
        api_version: 'v1',
        data: { id: '152598828503' },
        date_created: '2026-04-05T08:22:08Z',
        id: 130425051313,
        live_mode: true,
        type: 'payment',
        user_id: '251743149'
      }
    */

    /** Lo que se recibe si hubo un Error de pago: En este caso, el hubo un error de pago, por lo que el ID que se recibe en data.id corresponde al ID del pago. Con ese ID, puedes hacer un GET a https://api.mercadolibre.com/v1/payments/{id} Header Authorization: Bearer {token} para obtener toda la información sobre ese pago.
      
      {
        resource: 'https://api.mercadolibre.com/merchant_orders/152598828503',
        topic: 'merchant_order'
      }
      
      {
        resource: '169829829543',
        topic: 'payment' 
      }
    */

    if (payload.data?.id) {
      const companySearched = await this.companyService.findByMercadopagoUserId(payload?.customer_id);
      const preferenceSearched = await this.paymentsService.getMercadopagoPaymentById({
        id: payload.data.id,
        authorization: companySearched?.private_keys.mercadopago
      })
      const orderSearched = await this.ordersRepo.findOne({ where: { id: parseInt(preferenceSearched.external_reference) } })

      // El tenant persistido en la orden es la fuente canónica. No se debe
      // procesar un pago asociado a una empresa distinta.
      if (orderSearched && companySearched?.id !== orderSearched.tenant_id) {
        return;
      }

      if (payload.action === MercadopagoWebhookAction.PAYMENT_UPDATED) {
        if (orderSearched?.payment) {
          // Se actualiza los datos del pago en la orden.
          orderSearched.payment.status = preferenceSearched.status;
          orderSearched.payment.status_detail = preferenceSearched.status_detail;
          if (preferenceSearched.status_detail === MercadoPagoPaymentStatusDetailEnum.PENDING) {
            orderSearched.payment.order_status = PaymentStatusEnum.PENDING;
          }
          if (preferenceSearched.status_detail === MercadoPagoPaymentStatusDetailEnum.CANCELLED) {
            orderSearched.payment.order_status = PaymentStatusEnum.CANCELLED;
          }
          // Se guarda la orden actualizada.
          await this.ordersRepo.update({ id: orderSearched.id }, orderSearched);
          // Se restaura el inventario por cadaa item.
          await this.productsService.restoreCancelledProduct(
            orderSearched.items,
            orderSearched.tenant_id,
          );
          await this.notificationCompanyByEmail({
            from: `${companySearched?.name}`,
            to: companySearched?.email as string,
            topic: `${OrderTopicEnum.PAGO_PENDIENTE}`,
            order: orderSearched
          });
        }
      }

      if (payload.action === MercadopagoWebhookAction.PAYMENT_CREATED) {
        if (orderSearched && orderSearched.payment?.status_detail !== MercadoPagoPaymentStatusDetailEnum.ACCREDITED) {
          // Se actúaliza los datos del pago en la orden.
          orderSearched.payment = {
            ...orderSearched.payment,
            payment_id: String(payload.data.id),
            status: preferenceSearched.status,
            status_detail: preferenceSearched.status_detail,
          };

          // Se crea el payload para el envío.
          if (orderSearched.shipment) {
            const data: ImportMiCorreoShipmentDto = {
              customerId: companySearched?.private_keys.correo_argentino?.customer_id,
              extOrderId: orderSearched.id.toString(),
              orderNumber: orderSearched.id.toString(),
              sender: {
                name: companySearched?.name || ""
              },
              recipient: {
                name: orderSearched.shipment.fullName || "",
                phone: orderSearched.shipment.phone || "",
                email: orderSearched.shipment.email || "",
                cellPhone: orderSearched.shipment.phone || ""
              },
              shipping: {
                deliveryType: orderSearched.shipment.deliveredType || "",
                agency: orderSearched.shipment.pickupLocation || "",
                address: {
                  streetName: orderSearched.shipment.streetName || "",
                  streetNumber: orderSearched.shipment.streetNumber || "",
                  city: orderSearched.shipment.city || "",
                  provinceCode: orderSearched.shipment.provinceCode || "",
                  postalCode: orderSearched.shipment.postalCodeDestination || ""
                },
                ...orderSearched.shipment.dimensions
              }
            }
            // Se importa el envío a la plataforma de MiCorreo.
            await this.shipmentService.importMiCorreoShipment(data, {
              user: companySearched?.private_keys.correo_argentino?.user,
              password: companySearched?.private_keys.correo_argentino?.password,
              customer_id: companySearched?.private_keys.correo_argentino?.customer_id
            });
          }
          orderSearched.payment.order_status = PaymentStatusEnum.ACCREDITED;
          // Se guarda la orden actualizada.
          await this.ordersRepo.update({ id: orderSearched.id }, orderSearched);
          // Se descuenta el inventario y se registran unidades vendidas por cada item.
          await this.productsService.subtractSoldProduct(
            orderSearched.items,
            orderSearched.tenant_id,
          );
          await this.productsService.incrementSales(
            orderSearched?.items,
            orderSearched.tenant_id,
          );

          await this.notificationCompanyByEmail({
            from: `${companySearched?.name}`,
            to: companySearched?.email as string,
            topic: `${OrderTopicEnum.NUEVA_VENTA}`,
            order: orderSearched
          });

          await this.notificationCustomerByEmail({
            user: { email: companySearched?.email as string, pass: companySearched?.private_keys.smtp as string },
            from: `${companySearched?.name}`,
            to: orderSearched.shipment?.email || "",
            topic: `${OrderTopicEnum.PAGO_APROBADO}`,
            order: orderSearched
          })
        }
      }
    }

    // Mercado Pago espera una respuesta para validar que esa recepción fue correcta. Para eso, debes devolver un HTTP STATUS 200 (OK) o 201 (CREATED).
    throw new HttpException('Notificación recibida correctamente', HttpStatus.OK);
  }

  /**
   * Crea una orden interna.
   * @param data Datos para crear la orden.
   * @param calculateShipping Indica si se debe calcular el envío.
   * @returns La orden creada.
   */
  private async createOrderInternal(data: CreateOrderDto, calculateShipping: boolean) {
    const tenantId = this.tenantContext.getCompanyId();

    if (data.customer_id !== undefined) {
      const customer = await this.customersRepo.findOne({
        where: { id: data.customer_id, company: { id: tenantId } },
        select: ['id'],
      });

      if (!customer) {
        throw new HttpException(
          `Cliente ${data.customer_id} no pertenece a la empresa`,
          HttpStatus.NOT_FOUND,
        );
      }
    }

    let couponFound: { code: string; discount: number } | null = { code: "code", discount: 0 }; // Type Coupon

    /**
     *  let couponFound: Coupon | null;
        // Buscar el descuento de un cupon por su code: "code", si se proporciona desde el cliente
        if (data.coupon && typeof data.coupon === "string" && data.coupon.trim() !== "") {
          try {
            couponFound = await this.couponsService.findAndAppliDiscountCoupon(data.coupon.trim())
          } catch (error) {
            // Si el cupón no es válido, continuar sin cupón
            couponFound = null
          }
        }
     */

    // Espera a que todas las promesas se resuelvan
    const itemsSearchedList: OrderItemInterface[] = await Promise.all(
      data.items.map(async (el) => {
        try {
          // Busca y valida si un producto esta activo y/o posee stock y verifica la tenencia
          const productFound = await this.productsService.validateProductForSale(
            el.item_id,
            el.quantity,
            tenantId,
          );

          // Devuelve un "item" (para crear una nueva "order") con los datos de un producto buscado en la database
          return {
            item_id: productFound.id,
            name: productFound.name,
            quantity: el.quantity,
            price: productFound.price,
            discount: productFound.discount || 0,
            subtotal: (Number(productFound.price) * (1 - Number(productFound.discount) / 100)),
            image_url: productFound?.image?.secure_url,
            // se usa unicamente para calcular el volumen
            dimensions: productFound.dimensions
          }

        } catch (error: any) {
          throw new HttpException(error.message, HttpStatus.CONFLICT);
        }
      })
    )

    const subtotal = this.calculateItemsTotal(itemsSearchedList);

    const newOrderPayload: OrderInterface = {
      // coupon: { code: couponFound?.code || null, discount: couponFound?.discount || null },
      items: [...itemsSearchedList],
      payment: { order_status: PaymentStatusEnum.PENDING },
      tenant_id: tenantId,
      customer_id: data.customer_id ?? null,
      subtotal: subtotal,
      total: Number(subtotal) - (Number(subtotal) * Number(couponFound?.discount || 0) / 100)
    }

    const createdOrder = this.ordersRepo.create(newOrderPayload);
    const savedOrder = await this.ordersRepo.save(createdOrder);

    let shipmentData;
    let paymentData;
    let shipmentCostItem;
    
    // Si hay datos de envio y items, se calcula el costo de envío y las dimensiones del paquete.
    if (data.shipment && calculateShipping && data.items) {
      // Se calcula el costo de envío y las dimensiones del paquete.
      const { dimensions, rate } = await this.getShipmentCostMiCorreo(
        itemsSearchedList,
        data.shipment,
      );

      shipmentData = data.shipment
      ? {
        ...data.shipment,
        ...(calculateShipping
          ? { dimensions: dimensions, shipment_cost: rate }
          : { shipment_cost: 0 }),
        deliveryStatus: [{
          date: new Date().toISOString(),
          status: ShipmentStatusEnum.PENDING
        }]
      }
      : undefined;

      shipmentCostItem = {
        rate: rate,
        picture: AgencyIconEnum.CORREOARGENTINO,
        description: "Costo de envío por Correo Argentino"
      }
    }

    // Si hay datos de pago y items, se crea la preferencia en MercadoPago y se actualizan los datos de pago en la orden.
    if(data.payment && data.items) {
      // se crea la preferencia en MercadoPago
      const createdPreference = await this.createPaymentMercadopago(savedOrder, shipmentCostItem);
  
      // Se actualizan los datos de pago en la orden
      paymentData = {
        preference_id: createdPreference.id,
        method: data.payment?.method,
        payment_url: createdPreference.init_point,
        order_status: PaymentStatusEnum.PENDING,
      };
    }

    await this.ordersRepo.update(
      { id: savedOrder.id },
      {
        ...savedOrder,
        payment: paymentData,
        shipment: shipmentData
      }
    );

    return await this.ordersRepo.findOne({ where: { id: savedOrder.id } });
  }

  private async updateOrderInTransaction<T>(
    id: number,
    value: T | undefined,
    apply: (order: Order) => void,
    notifyCustomer: boolean,
  ) {
    if (value === undefined) {
      throw new HttpException('No hay datos para actualizar', HttpStatus.BAD_REQUEST);
    }

    const existingOrder = await this.ordersRepo.findOne({
      where: { id },
      select: ['id', 'tenant_id'],
    });
    if (!existingOrder) {
      throw new HttpException('Orden no encontrada', HttpStatus.NOT_FOUND);
    }

    await this.companyService.findOneByAdmin(existingOrder.tenant_id);

    let updatedOrder: Order;
    updatedOrder = await this.ordersRepo.manager.transaction(async (manager) => {
      const orderRepository = manager.getRepository(Order);
      const order = await orderRepository.findOne({
        where: { id, tenant_id: existingOrder.tenant_id },
      });

      if (!order) {
        throw new HttpException('Orden no encontrada', HttpStatus.NOT_FOUND);
      }

      apply(order);
      return orderRepository.save(order);
    });

    if (notifyCustomer) {
      await this.notifyOrderCustomer(updatedOrder);
    }

    return updatedOrder;
  }

  private async notifyOrderCustomer(order: Order) {
    const email = order.shipment?.email;
    if (!email) return;

    const company = await this.companyService.findOneById(order.tenant_id);

    await this.emailsService.sendMail({
      from: company.name,
      to: [email],
      subject: `Actualización de envío de tu compra #${order.id}`,
      htmlContent: `<p>Hola ${order.shipment?.fullName || ''},</p><p>La información de envío de tu orden fue actualizada.</p><p>Compra #${order.id}</p>`,
    }, [], {
      user: company.email,
      pass: company.private_keys?.smtp || '',
    });
  }

  // Funcion auxiliar para calcular el total de un carrito
  private calculateItemsTotal(items: OrderItemInterface[]): number {
    return items.reduce((acc, el) => acc + (el.subtotal * el.quantity), 0);
  }

  private calculateItemsVolume = async (items: OrderItemInterface[]): Promise<{
      width: number;
      height: number;
      length: number;
      weight: number;
      declaredValue: number;
  }> => {
    const dimensions = items.reduce((acc, el) => {
      const qty = el.quantity ?? 0;

      const width = el?.dimensions?.width ?? 0;
      const height = el?.dimensions?.height ?? 0;
      const length = el?.dimensions?.length ?? 0;
      const weight = el?.dimensions?.weight ?? 0;
      const price = Number(el?.price ?? 0);

      // Volumen de una unidad
      const volume = width * height * length;

      return {
        totalVolume: acc.totalVolume + (volume * qty),
        weight: acc.weight + (weight * qty),
        declaredValue: acc.declaredValue + (price * qty),
      };
    }, {
      totalVolume: 0,
      weight: 0,
      declaredValue: 0,
    });

    // Lado del cubo equivalente
    const cubeSide = Math.ceil(Math.cbrt(dimensions.totalVolume));

    return {
      width: cubeSide,
      height: cubeSide,
      length: cubeSide,
      weight: dimensions.weight,
      declaredValue: dimensions.declaredValue,
    };
  };

  // SERVICIOS DE PLATAFORMAS DE PAGO, LOGISTICA Y MENSAJERIA
  private async createPaymentMercadopago(data: Order,
    shipment?: { rate: number, picture: AgencyIconEnum, description: string }
  ): Promise<MercadopagoPreferenceCreatedPayload> {
    const newPreferencePayload: CreateMercadopagoPreferenceDto = {
      items: data?.items?.map((el) => ({
        id: el.item_id,
        title: el.name,
        quantity: Number(el.quantity),
        price_with_discounts: el.subtotal,
        picture_url: el?.image_url,
      })),
      order_id: data.id,
      company: {
        company: this.tenantContext.getCompanyName(),
        private_key: this.tenantContext.getTanantMercadopago(),
        domain: this.tenantContext.getCompanyDomain()
      },
      back_urls: {
        success: data.payment?.back_urls?.success || `${this.tenantContext.getCompanyDomain()}/payment`,
        failure: data.payment?.back_urls?.failure || `${this.tenantContext.getCompanyDomain()}/payment`,
        pending: data.payment?.back_urls?.pending || `${this.tenantContext.getCompanyDomain()}/payment`
      }
    }

    if(shipment) {
      // Se agrega el costo de envío, como item a la preferencia MercadoPago.
      newPreferencePayload.items?.push({
        title: "Costo de Envío",
        id: 0,
        price_with_discounts: shipment.rate,
        quantity: 1,
        category: ProductCategoryEnum.OTHER,
        picture_url: shipment.picture,
        description: shipment.description
      });
    }

    return await this.paymentsService.createMercadopagoPreference(newPreferencePayload);
  }

  // Función auxiliar para calcular las dimenciónes y el total del envio
  private async getShipmentCostMiCorreo(
    orderItems: OrderItemInterface[],
    shipmentData: CreateOrderShipmentDto,
  ): Promise<{
    rate: number,
    dimensions: { height: number, length: number, width: number, weight: number, declaredValue: number }
  }> {
    if (!orderItems.length) return { rate: 0, dimensions: { height: 0, length: 0, weight: 0, width: 0, declaredValue: 0 } };


    const shipmentDimensions = await this.calculateItemsVolume(orderItems);

    const shipmentCost = await this.shipmentService.getMiCorreoRates({
      dimensions: {
        height: shipmentDimensions.height,
        weight: shipmentDimensions.weight,
        width: Math.ceil(shipmentDimensions.width),
        length: shipmentDimensions.length
      },
      postalCodeDestination: shipmentData.postalCodeDestination,
      deliveredType: shipmentData.deliveredType,
    });

    const deliveryType = shipmentData.deliveredType?.toUpperCase() ?? 'D';
    const shipmentRate = shipmentCost?.rates?.find((rate) => {
      return rate.deliveredType === deliveryType && rate.productName === 'Correo Argentino Clasico';
    });

    return { rate: shipmentRate?.price ?? 0, dimensions: shipmentDimensions };
  }

  // Función auxiliar para notificar (Vendedor) por email cuando se concreta una orden
  private async notificationCompanyByEmail(data: {
    from: string,
    to: string,
    topic: string,
    order: Order,
  }) {
    const orderDate = data.order?.createdAt
      ? new Date(data.order.createdAt).toLocaleString('es-AR', {
          dateStyle: 'long',
          timeStyle: 'short',
        })
      : 'No disponible';

    const itemsRows = (data.order?.items ?? []).map((item) => `
      <tr>
        <td style="padding: 8px; border-bottom: 1px solid #e5e7eb;">${item.name}</td>
        <td style="padding: 8px; border-bottom: 1px solid #e5e7eb; text-align: center;">${item.quantity}</td>
        <td style="padding: 8px; border-bottom: 1px solid #e5e7eb; text-align: right;">$${Number(item.price).toFixed(2)}</td>
        <td style="padding: 8px; border-bottom: 1px solid #e5e7eb; text-align: center;">${item.discount ? `${item.discount}%` : 'Sin descuento'}</td>
        <td style="padding: 8px; border-bottom: 1px solid #e5e7eb; text-align: right;">$${Number(item.subtotal).toFixed(2)}</td>
      </tr>
    `).join('');

    const subtotal = Number(data.order?.subtotal ?? 0);
    const shippingCost = Number(data.order?.shipment?.shipment_cost ?? 0);
    const totalWithShipping = subtotal + shippingCost;

    const shipmentContent = data.order?.shipment
      ? `
        <p style="margin: 4px 0;"><strong>Destinatario:</strong> ${data.order.shipment.fullName || 'No informado'}</p>
        <p style="margin: 4px 0;"><strong>Correo:</strong> ${data.order.shipment.email || 'No informado'}</p>
        <p style="margin: 4px 0;"><strong>Teléfono:</strong> ${data.order.shipment.phone || 'No informado'}</p>
        <p style="margin: 4px 0;"><strong>Dirección:</strong> ${data.order.shipment.streetName || ''} ${data.order.shipment.streetNumber || ''}, ${data.order.shipment.city || ''}</p>
        <p style="margin: 4px 0;"><strong>Tipo de entrega:</strong> ${data.order.shipment.deliveredType === 'D' ? 'Entrega en Domicilio' : data.order.shipment.deliveredType === 'S' ? 'Retiro en Sucursal' : 'No informado'}</p>
        <p style="margin: 4px 0;"><strong>Costo de envío:</strong> $${Number(data.order.shipment.shipment_cost ?? 0).toFixed(2)}</p>
      `
      : '<p style="margin: 4px 0;">No hay datos de envío para esta orden.</p>';

    const paymentContent = data.order?.payment
      ? `
        <p style="margin: 4px 0;"><strong>Método:</strong> ${data.order.payment.method || 'No informado'}</p>
        <p style="margin: 4px 0;"><strong>Subtotal:</strong> $${subtotal.toFixed(2)}</p>
        <p style="margin: 4px 0;"><strong>Envío:</strong> $${shippingCost.toFixed(2)}</p>
        <p style="margin: 4px 0;"><strong>Total general:</strong> $${totalWithShipping.toFixed(2)}</p>
      `
      : '<p style="margin: 4px 0;">No hay datos de pago para esta orden.</p>';

    const mail: SendEmailDto = {
      from: `${env.APP_NAME} - ${data.from}`,
      subject: data.topic,
      to: [`${data.to}`],
      htmlContent: `
        <div style="font-family: Arial, sans-serif; max-width: 700px; margin: 0 auto; border: 1px solid #e5e7eb; border-radius: 10px; overflow: hidden; color: #111827;">
          <div style="background: #111827; color: #ffffff; padding: 24px;">
            <h2 style="margin: 0; font-size: 24px;">${data.topic}</h2>
            <p style="margin: 6px 0 0;">Orden #${data.order?.id ?? 'N/A'} • ${orderDate}</p>
          </div>
          <div style="padding: 24px; background: #ffffff;">
            <p style="margin: 0 0 8px;">Hola,</p>
            <p style="margin: 0 0 16px;">Se registró una nueva venta con los siguientes datos:</p>

            <div style="background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; padding: 12px; margin-bottom: 16px;">
              <p style="margin: 4px 0;"><strong>Estado de pago:</strong> ${data.order?.payment?.order_status || 'Pendiente'}</p>
              <p style="margin: 4px 0;"><strong>Subtotal:</strong> $${Number(data.order?.subtotal ?? 0).toFixed(2)}</p>
              <p style="margin: 4px 0;"><strong>Total:</strong> $${Number(data.order?.total ?? 0).toFixed(2)}</p>
            </div>

            <h3 style="margin: 0 0 8px;">Productos</h3>
            <table style="width: 100%; border-collapse: collapse; margin-bottom: 16px;">
              <thead>
                <tr style="background: #f3f4f6; text-align: left;">
                  <th style="padding: 8px; border-bottom: 1px solid #e5e7eb;">Producto</th>
                  <th style="padding: 8px; border-bottom: 1px solid #e5e7eb;">Cant.</th>
                  <th style="padding: 8px; border-bottom: 1px solid #e5e7eb;">Precio</th>
                  <th style="padding: 8px; border-bottom: 1px solid #e5e7eb;">Desc.</th>
                  <th style="padding: 8px; border-bottom: 1px solid #e5e7eb;">Subtotal</th>
                </tr>
              </thead>
              <tbody>
                ${itemsRows || '<tr><td colspan="5" style="padding: 8px;">No hay productos disponibles.</td></tr>'}
              </tbody>
            </table>

            <h3 style="margin: 0 0 8px;">Envío</h3>
            <div style="background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; padding: 12px; margin-bottom: 16px;">
              ${shipmentContent}
            </div>

            <h3 style="margin: 0 0 8px;">Pago</h3>
            <div style="background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; padding: 12px;">
              ${paymentContent}
            </div>
          </div>
        </div>
      `
    }
    await this.emailsService.sendMail(mail, [], {
      pass: env.SMTP_PASS,
      user: env.SMTP_USER
    });
  }

  // Función auxiliar para notificar (Comprador) por email cuando se concreta una orden
  private async notificationCustomerByEmail(data: {
    user: { pass: string, email: string },
    from: string,
    to: string,
    topic: string,
    order: Order,
  }) {
    const orderDate = data.order?.createdAt
      ? new Date(data.order.createdAt).toLocaleString('es-AR', {
          dateStyle: 'long',
          timeStyle: 'short',
        })
      : 'No disponible';

    const itemsRows = (data.order?.items ?? []).map((item) => `
      <tr>
        <td style="padding: 8px; border-bottom: 1px solid #e5e7eb;">${item.name}</td>
        <td style="padding: 8px; border-bottom: 1px solid #e5e7eb; text-align: center;">${item.quantity}</td>
        <td style="padding: 8px; border-bottom: 1px solid #e5e7eb; text-align: right;">$${Number(item.price).toFixed(2)}</td>
        <td style="padding: 8px; border-bottom: 1px solid #e5e7eb; text-align: right;">$${Number(item.subtotal).toFixed(2)}</td>
      </tr>
    `).join('');

    const subtotal = Number(data.order?.subtotal ?? 0);
    const shippingCost = Number(data.order?.shipment?.shipment_cost ?? 0);
    const totalWithShipping = subtotal + shippingCost;

    const shipmentContent = data.order?.shipment
      ? `
        <p style="margin: 4px 0;"><strong>Destinatario:</strong> ${data.order.shipment.fullName || 'No informado'}</p>
        <p style="margin: 4px 0;"><strong>Correo:</strong> ${data.order.shipment.email || 'No informado'}</p>
        <p style="margin: 4px 0;"><strong>Teléfono:</strong> ${data.order.shipment.phone || 'No informado'}</p>
        <p style="margin: 4px 0;"><strong>Dirección:</strong> ${data.order.shipment.streetName || ''} ${data.order.shipment.streetNumber || ''}, ${data.order.shipment.city || ''}</p>
        <p style="margin: 4px 0;"><strong>Tipo de entrega:</strong> ${data.order.shipment.deliveredType === 'D' ? 'Entrega en Domicilio' : data.order.shipment.deliveredType === 'S' ? 'Retiro en Sucursal' : 'No informado'}</p>
        <p style="margin: 4px 0;"><strong>Costo de envío:</strong> $${shippingCost.toFixed(2)}</p>
      `
      : '<p style="margin: 4px 0;">No hay datos de envío para esta orden.</p>';

    const paymentContent = data.order?.payment
      ? `
        <p style="margin: 4px 0;"><strong>Método:</strong> ${data.order.payment.method || 'No informado'}</p>
        <p style="margin: 4px 0;"><strong>Subtotal:</strong> $${subtotal.toFixed(2)}</p>
        <p style="margin: 4px 0;"><strong>Envío:</strong> $${shippingCost.toFixed(2)}</p>
        <p style="margin: 4px 0;"><strong>Total general:</strong> $${totalWithShipping.toFixed(2)}</p>
      `
      : '<p style="margin: 4px 0;">No hay datos de pago para esta orden.</p>';

    const mail: SendEmailDto = {
      from: `${data.from}`,
      subject: data.topic,
      to: [`${data.to}`],
      htmlContent: `
        <div style="font-family: Arial, sans-serif; max-width: 700px; margin: 0 auto; border: 1px solid #e5e7eb; border-radius: 10px; overflow: hidden; color: #111827;">
          <div style="background: #111827; color: #ffffff; padding: 24px;">
            <h2 style="margin: 0; font-size: 24px;">${data.topic}</h2>
            <p style="margin: 6px 0 0;">Orden #${data.order?.id ?? 'N/A'} • ${orderDate}</p>
          </div>
          <div style="padding: 24px; background: #ffffff;">
            <p style="margin: 0 0 8px;">Hola,</p>
            <p style="margin: 0 0 16px;">Tu compra se realizó con éxito. Estos son los detalles de tu pedido:</p>

            <h3 style="margin: 0 0 8px;">Productos</h3>
            <table style="width: 100%; border-collapse: collapse; margin-bottom: 16px;">
              <thead>
                <tr style="background: #f3f4f6; text-align: left;">
                  <th style="padding: 8px; border-bottom: 1px solid #e5e7eb;">Producto</th>
                  <th style="padding: 8px; border-bottom: 1px solid #e5e7eb;">Cant.</th>
                  <th style="padding: 8px; border-bottom: 1px solid #e5e7eb;">Precio</th>
                  <th style="padding: 8px; border-bottom: 1px solid #e5e7eb;">Subtotal</th>
                </tr>
              </thead>
              <tbody>
                ${itemsRows || '<tr><td colspan="4" style="padding: 8px;">No hay productos disponibles.</td></tr>'}
              </tbody>
            </table>

            <h3 style="margin: 0 0 8px;">Envío</h3>
            <div style="background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; padding: 12px; margin-bottom: 16px;">
              ${shipmentContent}
            </div>

            <h3 style="margin: 0 0 8px;">Pago</h3>
            <div style="background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; padding: 12px;">
              ${paymentContent}
            </div>
          </div>
        </div>
      `
    };
    await this.emailsService.sendMail(mail, [], {
      pass: data.user.pass,
      user: data.user.email
    });
  }
}
