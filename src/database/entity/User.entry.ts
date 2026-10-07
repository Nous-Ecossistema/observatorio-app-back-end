import { BaseEntity, Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from "typeorm";
import type { Role } from "../../plugins/auth/roles";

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

  // Papel RBAC (fonte: `plugins/auth/roles.ts`). Default mínimo 'user' —
  // promoção a 'admin' só via seed dev (`bun run seed:admin`) ou SQL manual.
  // Nunca aceitar `role` vindo do body de register/login.
  @Column({ type: 'varchar', default: 'user' })
    role!: Role

  @UpdateDateColumn()
    updatedAt!: Date
  @CreateDateColumn()
    createdAt!: Date
}