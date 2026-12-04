import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn
} from 'typeorm';
import { CompanyEntity } from '../../../core/company/entities/company.entity';
import { Order } from '../../orders/entities/order.entity';

export interface CustomerAddress {
  streetNumber?: string;
  streetName?: string;
  neighborhood?: string;
  city?: string;
  province?: string;
  country?: string;
  postalCode?: number;
}

@Entity('customers')
export class Customer {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: 'varchar', length: 255 })
  name!: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  email?: string | null;

  @Column({ type: 'varchar', length: 510, nullable: true })
  picture?: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  identity?: string | null;

  @Column({ type: 'int', unsigned: true, nullable: true })
  age?: number | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  nationality?: string | null;

  @Column({ type: 'varchar', length: 30, nullable: true })
  phone?: string | null;

  @Column('json', { nullable: true })
  address?: CustomerAddress | null;

  @Column({ type: 'varchar', length: 255, nullable: true, select: false })
  password?: string | null;

  @ManyToOne(() => CompanyEntity, (company) => company.customers, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'tenant_id' })
  company!: CompanyEntity;

  @OneToMany(() => Order, (order) => order.customer)
  orders!: Order[];

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
