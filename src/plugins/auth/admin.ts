// Admin dev-only (`bun run seed:admin`): register público nunca define papel.
// Aborta em produção; credenciais via env (`DEV_ADMIN_*`).

import User from "../../database/entity/User.entry";
import { Auth } from "../../helpers/auth";
import { Role } from "./roles";

function assertDev(): void {
  if ((process.env.NODE_ENV ?? '').toLowerCase() === 'production') {
    throw new Error('Módulo admin indisponível em produção')
  }
}

export interface AdminSeed {
  name: string
  username: string
  email: string
  password: string
}

export function readSeed(): AdminSeed {
  return {
    name: process.env.DEV_ADMIN_NAME ?? 'Admin Local',
    username: process.env.DEV_ADMIN_USERNAME ?? 'admin',
    email: process.env.DEV_ADMIN_EMAIL ?? 'admin@local.test',
    password: process.env.DEV_ADMIN_PASSWORD ?? 'admin12345',
  }
}

/** Promove o usuário existente a `admin`. Retorna `false` se não existir. */
export async function promote(email: string): Promise<boolean> {
  assertDev()
  const user = await User.findOneBy({ email: email.trim().toLowerCase() })
  if (!user) return false
  user.role = Role.Admin
  await user.save()
  return true
}

/** Garante o admin (promove ou cria). Idempotente. */
export async function ensureAdmin(seed: AdminSeed = readSeed()): Promise<User> {
  assertDev()
  const email = seed.email.trim().toLowerCase()
  const existing = await User.findOneBy({ email })
  if (existing) {
    existing.role = Role.Admin
    existing.password = await Auth.hashPassword(seed.password)
    await existing.save()
    return existing
  }
  const user = User.create({
    name: seed.name.trim(),
    username: seed.username.trim(),
    email,
    password: await Auth.hashPassword(seed.password),
    role: Role.Admin,
    language: 'pt-BR',
  })
  await user.save()
  return user
}
