import { BaseEntity, Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from "typeorm";
import { Role } from "../../plugins/auth/roles";

@Entity('users')
export default class User extends BaseEntity {
  @PrimaryGeneratedColumn()
    id!: number

  @Column({ type: 'varchar' })
    name!: string
  @Column({ type: 'text', unique: true })
    username!: string
  @Column({ type: 'varchar', unique: true })
    email!: string
  @Column({ type: 'varchar', default: 'pt-BR' })
    language!: string

  @Column({ type: 'text', select: false })
    password!: string

  @Column({ type: 'simple-enum', enum: Role, default: Role.User })
    role!: Role

  @UpdateDateColumn()
    updatedAt!: Date
  @CreateDateColumn()
    createdAt!: Date
}