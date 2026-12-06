import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { CompanyEntity } from '../../../core/company/entities/company.entity';
import { Customer } from '../../customers/entities/customer.entity';
import { PaymentStatusEnum } from '../../payments/enum/payment-status.enum';
import { OrderItemInterface } from '../interfaces/order-item.interface';
import { OrderPaymentInterface } from '../interfaces/order-payment.interface';
import { OrderShipmentInterface } from '../interfaces/order-shipment.interface';

@Entity('orders')
export class Order {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'customer_id', nullable: true })
  customer_id?: number | null;

  @ManyToOne(() => Customer, (customer) => customer.orders, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'customer_id' })
  customer?: Customer;

  @Column({ name: 'tenant_id' })
  tenant_id: number;

  @ManyToOne(() => CompanyEntity, (company) => company.orders, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'tenant_id' })
  company!: CompanyEntity;

  @Column('json')
  items: OrderItemInterface[];

  @Column('json', { nullable: true })
  shipment?: OrderShipmentInterface;

  @Column('decimal', { precision: 10, scale: 2 })
  subtotal: number;

  @Column('decimal', { precision: 10, scale: 2 })
  total: number;

  @Column('json', { nullable: true })
  payment?: OrderPaymentInterface;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  // Método helper para calcular el total
  calculateTotal(): number {
    if (!this.items) return 0;

    const subtotal = this.items.reduce((sum, detail) => {
      const itemTotal = detail.price * detail.quantity;
      const discount = detail.discount || 0;
      return sum + (itemTotal - discount);
    }, 0);

    /** Aplicar cupón si existe
    if (this.coupon) {
      subtotal -= this.coupon.discount
    }
    */

    return Math.max(0, subtotal); // Asegurar que no sea negativo
  }

  // Método helper para verificar si la orden está pagada
  isPaid(): boolean {
    return this.payment?.order_status === PaymentStatusEnum.ACCREDITED;
  }

  // Método helper para verificar si la orden está cancelada
  isCancelled(): boolean {
    return this.payment?.order_status === PaymentStatusEnum.CANCELLED;
  }

  // Método helper para verificar si la orden está pendiente
  isPending(): boolean {
    return this.payment?.order_status === PaymentStatusEnum.PENDING;
  }
}
