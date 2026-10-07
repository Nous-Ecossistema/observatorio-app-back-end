// Threat model: access tokens are short-lived, stateless JWTs (Bearer, 15m).
// Long-lived session continuity lives in opaque refresh tokens that are
// STATEFUL: only a SHA-256 hash is stored here — the raw token is never
// persisted, so a DB leak alone does not yield usable sessions.
// Rotation: every use of a refresh token invalidates it (`revokedAt` +
// `replacedByHash`) and mints a successor. Re-presenting an already-rotated
// token signals token theft, triggering revocation of the whole token family.

import { BaseEntity, Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, UpdateDateColumn } from "typeorm";
import User from "./User.entry";

@Entity('refresh_tokens')
export default class RefreshToken extends BaseEntity {
  @PrimaryGeneratedColumn()
    id!: number

  @Index()
  @Column({ type: 'integer' })
    userId!: number

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
    user!: User

  // SHA-256 hex of the opaque token. Unique so each live token maps to one row.
  @Column({ type: 'varchar', unique: true })
    tokenHash!: string

  @Index()
  @Column({ type: 'datetime' })
    expiresAt!: Date

  // Set when the token is consumed by rotation OR invalidated by logout/theft.
  @Column({ type: 'datetime', nullable: true })
    revokedAt!: Date | null

  // Hash of the rotation successor. Present => "rotated" (reuse = suspected
  // theft). Absent on a revoked row => "logout-revoked" (reuse = plain 401).
  @Column({ type: 'varchar', nullable: true })
    replacedByHash!: string | null

  @UpdateDateColumn()
    updatedAt!: Date
  @CreateDateColumn()
    createdAt!: Date
}
