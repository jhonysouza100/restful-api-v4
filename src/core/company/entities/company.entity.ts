import {
  Column,
  CreateDateColumn,
  Entity,
  JoinTable,
  ManyToMany,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Product } from '../../../modules/products/entities/product.entity';
import { Customer } from '../../../modules/customers/entities/customer.entity';
import { Order } from '../../../modules/orders/entities/order.entity';
import { AdminEntity } from '../../admins/entities/admin.entity';
import {
  CreateAccessKeysDto,
  CreatePrivateKeysDto,
} from '../dtos/update-company.dto';

@Entity('companies')
export class CompanyEntity {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: 'varchar', length: 100, unique: true })
  name!: string;

  @Column({ type: 'varchar', length: 255, unique: true })
  email!: string;

  @Column({ type: 'varchar', length: 255, unique: true, nullable: true })
  domain!: string;

  @Column({ type: 'varchar', length: 510, nullable: true })
  picture!: string;

  @Column({ type: 'boolean', nullable: true, default: false })
  verified?: boolean;

  @Column({ type: 'json', nullable: true })
  access_keys!: CreateAccessKeysDto;

  @Column({ type: 'json', nullable: true, select: false })
  private_keys!: CreatePrivateKeysDto;

  @ManyToMany(() => AdminEntity, (admin) => admin.companies)
  @JoinTable({
    name: 'admin_companies',
    joinColumn: { name: 'company_id', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'admin_id', referencedColumnName: 'id' },
  })
  admins!: AdminEntity[];

  @OneToMany(() => Product, (product) => product.company)
  products!: Product[];

  @OneToMany(() => Customer, (customer) => customer.company)
  customers!: Customer[];

  @OneToMany(() => Order, (order) => order.company)
  orders!: Order[];

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
