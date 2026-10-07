import z from 'zod'

// Validação fail-closed das variáveis de ambiente no boot (antes de
// `datasource.initialize()`). Qualquer segredo fraco/ausente ou TTL malformado
// aborta o processo com exit(1) em vez de subir um servidor inseguro ou
// propenso a 500s com vazamento de detalhes internos.

const JWT_EXPIRES_IN_RE = /^(\d+)\s*([smh])$/

/** Converte `JWT_EXPIRES_IN` ('15m', '1h', '90s' ou segundos puros) em segundos. `null` se inválido. */
export function jwtExpiresInToSec(raw: string): number | null {
  const trimmed = raw.trim()
  if (/^\d+$/.test(trimmed)) return Number(trimmed)
  const match = JWT_EXPIRES_IN_RE.exec(trimmed)
  if (!match?.[1] || !match[2]) return null
  const amount = Number(match[1])
  const multiplier = match[2] === 's' ? 1 : match[2] === 'm' ? 60 : 3600
  return amount * multiplier
}

/** Teto do access JWT: 1h (stateless e irrevogável — vida longa demais vira sessão imortal). */
export const MAX_JWT_EXPIRES_IN_SEC = 3600

const blankToUndefined = (value: unknown) => (value === '' ? undefined : value)

const envSchema = z.object({
  NODE_ENV: z.string().optional(),
  JWT_SECRET: z
    .string({ required_error: 'JWT_SECRET não definido' })
    .min(32, 'JWT_SECRET deve ter ao menos 32 caracteres'),
  ARGON_TOKEN: z
    .string({ required_error: 'ARGON_TOKEN não definido' })
    .min(16, 'ARGON_TOKEN deve ter ao menos 16 caracteres'),
  JWT_EXPIRES_IN: z.preprocess(
    blankToUndefined,
    z
      .string()
      .default('15m')
      .refine((v) => jwtExpiresInToSec(v) !== null, {
        message: "JWT_EXPIRES_IN inválido (use como '90s', '15m', '1h' ou segundos)",
      })
      .refine((v) => (jwtExpiresInToSec(v) ?? Number.POSITIVE_INFINITY) <= MAX_JWT_EXPIRES_IN_SEC, {
        message: 'JWT_EXPIRES_IN acima do teto de 1h',
      }),
  ),
  REFRESH_TOKEN_EXPIRES_IN_DAYS: z.preprocess(
    blankToUndefined,
    z.coerce.number().int().min(1).max(365).default(30),
  ),
})

export type ValidEnv = z.infer<typeof envSchema>

/** Valida `process.env` e aborta o boot (exit 1) se algo estiver inválido. */
export function validateEnv(): ValidEnv {
  const parsed = envSchema.safeParse(process.env)
  if (!parsed.success) {
    console.error('Configuração inválida — abortando boot:')
    for (const issue of parsed.error.issues) {
      console.error(`  ${issue.path.join('.')}: ${issue.message}`)
    }
    process.exit(1)
  }
  return parsed.data
}
