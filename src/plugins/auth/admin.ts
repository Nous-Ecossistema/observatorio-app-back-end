// Helpers de administração — SOMENTE DESENVOLVIMENTO.
//
// `register` público sempre cria `role: 'user'` (o body nunca define papel),
// então o primeiro admin precisa nascer por aqui (`bun run seed:admin`) ou via
// SQL manual (`UPDATE users SET role = 'admin' WHERE email = '...'`).
//
// Trava fail-closed: qualquer função deste módulo lança se
// `NODE_ENV=production`. Credenciais default vêm de env (`DEV_ADMIN_*`), nunca
// hardcoded — os valores abaixo são placeholders óbvios de dev local.

import User from "../../database/entity/User.entry";
import { hashPassword } from "../../helpers/auth";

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

export function readAdminSeed(): AdminSeed {
  return {
    name: process.env.DEV_ADMIN_NAME ?? 'Admin Local',
    username: process.env.DEV_ADMIN_USERNAME ?? 'admin',
    email: process.env.DEV_ADMIN_EMAIL ?? 'admin@local.test',
    password: process.env.DEV_ADMIN_PASSWORD ?? 'admin12345',
  }
}

/** Promove o usuário existente a `admin`. Retorna `false` se não existir. */
export async function promoteToAdmin(email: string): Promise<boolean> {
  assertDev()
  const user = await User.findOneBy({ email: email.trim().toLowerCase() })
  if (!user) return false
  user.role = 'admin'
  await user.save()
  return true
}

/**
 * Garante um admin: promove se o email já existir, senão cria a conta com
 * `role: 'admin'`. Idempotente — rodar 2x só atualiza a senha/papel.
 */
export async function ensureAdminUser(seed: AdminSeed = readAdminSeed()): Promise<User> {
  assertDev()
  const email = seed.email.trim().toLowerCase()
  const existing = await User.findOneBy({ email })
  if (existing) {
    existing.role = 'admin'
    existing.password = await hashPassword(seed.password)
    await existing.save()
    return existing
  }
  const user = User.create({
    name: seed.name.trim(),
    username: seed.username.trim(),
    email,
    password: await hashPassword(seed.password),
    role: 'admin',
    language: 'pt-BR',
  })
  await user.save()
  return user
}
