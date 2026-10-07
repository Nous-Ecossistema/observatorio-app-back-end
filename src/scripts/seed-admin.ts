// CLI dev: `bun run seed:admin` — garante o usuário admin local.
// Recusa produção (trava também existe em `plugins/auth/admin.ts`).

import dotenv from 'dotenv'

dotenv.config()

if ((process.env.NODE_ENV ?? '').toLowerCase() === 'production') {
  console.error('seed:admin indisponível em produção')
  process.exit(1)
}

import datasource from '../database/datasource'
import { ensureAdminUser, readAdminSeed } from '../plugins/auth/admin'
import { validateEnv } from '../helpers/env'

validateEnv()
await datasource.initialize()

const seed = readAdminSeed()
const admin = await ensureAdminUser(seed)
console.log(`Admin garantido: id=${admin.id} email=${admin.email} role=${admin.role}`)

await datasource.destroy()
process.exit(0)
