import { argon2id, hash as h, verify as v } from 'argon2'
import { SignJWT, jwtVerify as verify } from 'jose'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import z from 'zod'
import RefreshToken from '../database/entity/RefreshToken.entry'

// --- Argon2 (hash de senhas) ---

function getArgonSecret(): Buffer {
  const secret = process.env.ARGON_TOKEN
  if (!secret || secret.length === 0) {
    throw new Error("Variável ARGON_TOKEN não definida")
  }
  return Buffer.from(secret)
}

/** Parâmetros argon2id pinados (OWASP: 19 MiB, t=2, p=1). Verify lê do hash; pinar documenta o custo. */
const ARGON_HASH_OPTS = { type: argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 } as const

/** Gera o hash argon2 de uma senha em texto puro. */
export function hashPassword(password: string) {
  return h(password, { ...ARGON_HASH_OPTS, secret: getArgonSecret() })
}

/** Confere uma senha em texto puro contra o hash armazenado. */
export function verifyPassword(digest: string, password: string) {
  return v(digest, password, { secret: getArgonSecret() })
}

// --- JWT (tokens Bearer de sessão) ---

export interface SessionPayload {
  sub: string
  email: string
}

// Validação runtime do payload (jose tipa como `JWTPayload` genérico, sem
// `email`): em vez de afirmar o tipo com cast, prova-se a forma aqui — token
// sem `sub`/`email` string cai no `catch` de quem chama (401), nunca avança
// com `email: undefined`.
const sessionPayloadSchema = z.object({
  sub: z.string().min(1),
  email: z.string().min(1),
})

function getSecretKey(): Uint8Array {
  const secret = process.env.JWT_SECRET
  if (!secret || secret.length === 0) {
    throw new Error('Variável JWT_SECRET não definida')
  }
  return new TextEncoder().encode(secret)
}

export function getJwtExpiresIn(): string {
  return process.env.JWT_EXPIRES_IN || '15m'
}

/** Assina um novo token Bearer para a sessão do usuário. */
export async function jwtSign(user: { id: number; email: string }): Promise<string> {
  return new SignJWT({ email: user.email })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(String(user.id))
    .setJti(randomUUID())
    .setIssuedAt()
    .setExpirationTime(getJwtExpiresIn())
    .sign(getSecretKey())
}

/** Valida um token Bearer e retorna o payload da sessão. Lança erro se inválido/expirado. */
export async function jwtVerify(token: string): Promise<SessionPayload & { iat?: number; exp?: number }> {
  const { payload } = await verify(token, getSecretKey(), { algorithms: ['HS256'] })
  const session = sessionPayloadSchema.parse(payload)
  // `iat`/`exp` já foram validados pelo jose (`exp` inclusive rejeita
  // expirado); repassados como metadados opcionais quando numéricos.
  const iat = payload.iat
  const exp = payload.exp
  return {
    ...session,
    ...(typeof iat === 'number' ? { iat } : {}),
    ...(typeof exp === 'number' ? { exp } : {}),
  }
}

/**
 * Extrai o token do header `Authorization: Bearer <token>`.
 * Retorna `null` quando ausente ou malformado.
 */
export function extractBearerToken(header?: string | null): string | null {
  if (!header) return null
  const [scheme, ...rest] = header.split(' ')
  if (!scheme || scheme.toLowerCase() !== 'bearer') return null
  const token = rest.join(' ').trim()
  return token.length > 0 ? token : null
}

// --- Refresh tokens opacos (sessão stateful) ---

/** Nome do cookie que transporta o refresh token opaco. */
export const REFRESH_COOKIE_NAME = 'refresh_token'

/** Path do cookie restrito às rotas de autenticação (menor superfície de envio). */
export const REFRESH_COOKIE_PATH = '/auth'

/**
 * Gera um refresh token opaco de 384 bits (48 bytes) em base64url.
 * Entropia alta + sem estrutura legível: não vaza nada sozinho e resiste a
 * adivinhação mesmo com o hash SHA-256 exposto.
 */
export function generateRefreshToken(): string {
  return randomBytes(48).toString('base64url')
}

/**
 * SHA-256 hex do token opaco. É o que vai ao banco — o token bruto nunca é
 * persistido, então um vazamento do DB não entrega sessões utilizáveis.
 */
export function hashRefreshToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex')
}

/** TTL do refresh token em dias (env `REFRESH_TOKEN_EXPIRES_IN_DAYS`, padrão 30, teto 365). */
export function getRefreshTokenExpiresInDays(): number {
  const raw = process.env.REFRESH_TOKEN_EXPIRES_IN_DAYS
  const parsed = raw !== undefined && raw !== '' ? Number(raw) : NaN
  if (!Number.isFinite(parsed)) return 30
  return Math.min(365, Math.max(1, Math.floor(parsed)))
}

/** TTL do refresh token em segundos (para `Max-Age` do cookie e `expiresAt`). */
export function getRefreshTokenMaxAgeSec(): number {
  return getRefreshTokenExpiresInDays() * 24 * 60 * 60
}

/**
 * Lê um cookie pelo nome a partir do header `Cookie` bruto.
 * Retorna `null` quando o header está ausente, excede 8 KB, o cookie não
 * existe/vazio, o valor excede 256 chars ou há valores DISTINTOS duplicados
 * (ambiguidade = rejeita; repetição idêntica é tolerada).
 */
export function parseCookieHeader(header: string | undefined, name: string): string | null {
  if (!header || header.length > 8 * 1024) return null
  let found: string | null = null
  for (const part of header.split(';')) {
    const idx = part.indexOf('=')
    if (idx === -1) continue
    if (part.slice(0, idx).trim() !== name) continue
    let value = part.slice(idx + 1).trim()
    if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) {
      value = value.slice(1, -1)
    }
    if (!value) continue
    let decoded: string
    try {
      decoded = decodeURIComponent(value)
    } catch {
      decoded = value
    }
    if (found === null) {
      found = decoded
    } else if (found !== decoded) {
      return null
    }
  }
  if (!found || found.length > 256) return null
  return found
}

/**
 * `Secure` é fail-closed: presente por padrão (inclusive com `NODE_ENV`
 * ausente). Omitido SOMENTE em desenvolvimento/teste local (`NODE_ENV` =
 * `development`/`test`, onde HTTPS quebra o localhost) ou com
 * `COOKIE_SECURE=0`. Produção nunca deve definir essas exceções.
 */
export function isSecureCookie(): boolean {
  const flag = process.env.COOKIE_SECURE?.toLowerCase()
  if (flag === '0' || flag === 'false') return false
  const env = (process.env.NODE_ENV ?? 'production').toLowerCase()
  return env !== 'development' && env !== 'test'
}

/**
 * Headers de segurança para respostas que carregam tokens ou dados de sessão:
 * `no-store` (nada de cache em disco do token) + anti-sniffing de MIME.
 */
export function applySessionSecurityHeaders(response: {
  setHeader: (name: string, value: string) => unknown
}): void {
  response.setHeader('Cache-Control', 'no-store')
  response.setHeader('X-Content-Type-Options', 'nosniff')
}

/**
 * Monta o valor completo do header `Set-Cookie` do refresh token.
 *
 * - `HttpOnly`: JS do browser não lê o token (mitiga exfiltração via XSS).
 * - `Secure`: só trafega em HTTPS (mitiga sniffing de rede).
 * - `SameSite=Lax`: o cookie acompanha navegações top-level GET mas NÃO é
 *   enviado em POSTs cross-site (fetch/form de um site atacante), o que
 *   mitiga CSRF contra `/auth/refresh` sem quebrar fluxos legítimos de SPA +
 *   API no mesmo site (onde as chamadas são same-site). `Strict` daria
 *   proteção marginalmente maior, mas quebraria logins retomados via link
 *   externo/redirecionamento; `None` exigiria CORS aberto e exporia o
 *   refresh a qualquer site — por isso `Lax` é o equilíbrio recomendado.
 * - `Path=/auth`: o browser só envia o cookie às rotas de autenticação.
 *
 * IMPORTANTE: usar via `response.setHeader('Set-Cookie', ...)` — NUNCA via
 * `response.setCookie()`, que emite apenas `nome=valor` sem atributos e
 * geraria um segundo header inseguro duplicado (limitação do
 * @asterflow/response 2.2.0).
 */
export function buildRefreshCookie(token: string, opts?: { maxAgeSec?: number }): string {
  const maxAgeSec = opts?.maxAgeSec ?? getRefreshTokenMaxAgeSec()
  const expires = new Date(Date.now() + maxAgeSec * 1000).toUTCString()
  return (
    `${REFRESH_COOKIE_NAME}=${encodeURIComponent(token)}` +
    `; Path=${REFRESH_COOKIE_PATH}` +
    `; Max-Age=${maxAgeSec}` +
    `; Expires=${expires}` +
    `; HttpOnly` +
    (isSecureCookie() ? `; Secure` : ``) +
    `; SameSite=Lax`
  )
}

/** Cookie de limpeza (logout): mesmo nome/path, `Max-Age=0` para expirar já. */
export function buildClearedRefreshCookie(): string {
  return (
    `${REFRESH_COOKIE_NAME}=` +
    `; Path=${REFRESH_COOKIE_PATH}` +
    `; Max-Age=0` +
    `; Expires=Thu, 01 Jan 1970 00:00:00 GMT` +
    `; HttpOnly` +
    (isSecureCookie() ? `; Secure` : ``) +
    `; SameSite=Lax`
  )
}

// --- Manutenção da tabela `refresh_tokens` (teto anti-crescimento) ---

/** Teto de sessões de refresh ativas por usuário (as mais antigas caem primeiro). */
export const MAX_ACTIVE_REFRESH_SESSIONS = 20

/**
 * Emite e persiste um refresh token para o usuário (com 1 retry em colisão
 * de hash). Retorna o token opaco bruto (só o SHA-256 vai ao banco).
 * Aceita um token explícito p/ a rotação (o `replacedByHash` precisa ser
 * conhecido antes do INSERT do sucessor).
 */
export async function insertRefreshToken(
  userId: number,
  maxAgeSec: number = getRefreshTokenMaxAgeSec(),
  token: string = generateRefreshToken(),
): Promise<string> {
  for (let attempt = 0; ; attempt++) {
    try {
      await RefreshToken.create({
        userId,
        tokenHash: hashRefreshToken(token),
        expiresAt: new Date(Date.now() + maxAgeSec * 1000),
      }).save()
      return token
    } catch (err) {
      if (!(err instanceof Error) || !/UNIQUE/i.test(err.message) || attempt >= 1) throw err
      token = generateRefreshToken()
    }
  }
}

/** Revoga todos os refresh tokens ativos do usuário (logout / suspeita de roubo). */
export async function revokeRefreshFamily(userId: number, now: Date = new Date()): Promise<void> {
  const family = await RefreshToken.findBy({ userId })
  for (const token of family) {
    if (!token.revokedAt) {
      token.revokedAt = now
      await token.save()
    }
  }
}

/**
 * Poda oportunista (melhor esforço): apaga expirados + revogados por logout
 * (sem `replacedByHash`, sem valor forense). Rotacionados são preservados até
 * expirar para que o reuso dispare a detecção de roubo. Chamado sem cron —
 * a cada login/register/refresh.
 */
export async function purgeExpiredRefreshTokens(): Promise<void> {
  const now = new Date()
  await RefreshToken.createQueryBuilder()
    .delete()
    .where('expiresAt <= :now', { now })
    .orWhere('revokedAt IS NOT NULL AND replacedByHash IS NULL')
    .execute()
}

/** Derruba as sessões ativas mais antigas além de `MAX_ACTIVE_REFRESH_SESSIONS`. */
export async function enforceRefreshSessionCap(userId: number): Promise<void> {
  const active = await RefreshToken.createQueryBuilder('t')
    .where('t.userId = :userId', { userId })
    .andWhere('t.revokedAt IS NULL')
    .andWhere('t.expiresAt > :now', { now: new Date() })
    .orderBy('t.createdAt', 'ASC')
    .getMany()
  const overflow = active.length - MAX_ACTIVE_REFRESH_SESSIONS
  if (overflow <= 0) return
  const now = new Date()
  for (const token of active.slice(0, overflow)) {
    token.revokedAt = now
    await token.save()
  }
}
