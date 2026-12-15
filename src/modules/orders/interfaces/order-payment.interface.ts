import { PaymentMethodsEnum } from '../../payments/enum/payment-methods.enum';
import { PaymentStatusEnum } from '../../payments/enum/payment-status.enum';

export class OrderPaymentInterface {
  method?: PaymentMethodsEnum;
  preference_id?: string;
  payment_url?: string;
  payment_id?: string;
  order_status?: PaymentStatusEnum;
  status?: string;
  status_detail?: string;
  back_urls?: {
    success?: string;
    failure?: string;
    pending?: string;
  };
}
