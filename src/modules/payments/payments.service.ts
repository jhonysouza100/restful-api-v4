import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { env } from '../../common/config/env.config';
import { CreateMercadopagoPreferenceDto } from './dto/create-mercadopago-preference.dto';
import { MercadoPagoPayment } from './interfaces/mercadopago-payment.interface';
import { MercadopagoPreferenceCreatedPayload } from './interfaces/mercadopago-preference-created.interface';
import { CreateMercadopagoPreferenceInterface } from './interfaces/mercadopago-preference.interface';

@Injectable()
export class PaymentsService {
  async createMercadopagoPreference(
    data: CreateMercadopagoPreferenceDto,
  ): Promise<MercadopagoPreferenceCreatedPayload> {
    // Se monta el cuerpo de la preferencia a enviar a la API de Mercado Pago
    const createMercadopagoPreferencePayload: CreateMercadopagoPreferenceInterface =
      {
        items: data?.items?.map((el) => ({
          id: el.id.toString(),
          title: el.title,
          quantity: Number(el.quantity),
          unit_price: el.price_with_discounts,
          currency_id: 'ARS',
          category_id: el.category,
          description: el.description,
          picture_url: el.picture_url,
        })),
        auto_return: 'approved',
        back_urls: {
          success: `${data.back_urls?.success || `${data.company.domain}/payment/mercadopago`}`,
          failure: `${data.back_urls?.failure || `${data.company.domain}/payment/mercadopago`}`,
          pending: `${data.back_urls?.pending || `${data.company.domain}/payment/mercadopago`}`,
        },
        external_reference: data.order_id.toString(),
        notification_url: `${env.SERVER_URL}/api/v1/orders/confirm/mercadopago`,
        statement_descriptor: `${data.company.company}`,
        payment_methods: {
          excluded_payment_types: data.payment_methods?.excluded_payment_types,
          excluded_payment_methods:
            data.payment_methods?.excluded_payment_methods,
          installments: data.payment_methods?.installments,
          default_payment_method_id:
            data.payment_methods?.default_payment_method_id,
        },
      };

    try {
      // Crear la preferencia en Mercadopago
      const response = await fetch(
        'https://api.mercadopago.com/checkout/preferences',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${data.company.private_key}`,
            'Content-Type': 'application/json',
            // Integrator Id
            'x-integrator-id': 'dev_24c65fb163bf11ea96500242ac130004',
          },
          body: JSON.stringify(createMercadopagoPreferencePayload),
        },
      );

      const responseBody = await response.json();
      if (!response.ok) {
        throw new HttpException(
          `Mercado Pago rechazó la preferencia: ${responseBody?.message || response.statusText}`,
          HttpStatus.BAD_GATEWAY,
        );
      }

      return responseBody as MercadopagoPreferenceCreatedPayload;
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Error desconocido';

      // Error en la comunicación con MercadoPago
      throw new HttpException(
        `Error de comunicación con MercadoPago: ${message}`,
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
  }

  async getMercadopagoPaymentById(data: {
    id?: string;
    authorization?: string;
  }): Promise<MercadoPagoPayment> {
    try {
      const response = await fetch(
        `https://api.mercadopago.com/v1/payments/${data.id}`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${data.authorization}`,
          },
        },
      );

      const responseBody = await response.json();
      if (!response.ok) {
        throw new HttpException(
          `Mercado Pago rechazó la consulta: ${responseBody?.message || response.statusText}`,
          HttpStatus.BAD_GATEWAY,
        );
      }

      return responseBody as MercadoPagoPayment;
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Error desconocido';

      // Error en la comunicación con MercadoPago
      throw new HttpException(
        `Error de comunicación con MercadoPago: ${message}`,
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
  }
}
