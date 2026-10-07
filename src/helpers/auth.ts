import { argon2id, hash as h, verify as v } from 'argon2'
import { SignJWT, jwtVerify as verify } from 'jose'
import { randomUUID } from 'node:crypto'
import z from 'zod'

export interface SessionPayload {
  sub: string
  email: string
}

// O jose tipa o payload como genérico: valida `sub`/`email` aqui.
// Token sem esses campos cai no 401 de quem chama.
const sessionPayloadSchema = z.object({
  sub: z.string().min(1),
  email: z.string().min(1),
})

// Refresh carrega `kind: 'refresh'`; sem ele, o token é rejeitado.
// A separação access/refresh é pelo claim (segredo único).
const refreshPayloadSchema = sessionPayloadSchema.extend({
  kind: z.literal('refresh'),
})

/** Parâmetros argon2id pinados (OWASP: 19 MiB, t=2, p=1). Verify lê do hash; pinar documenta o custo. */
const ARGON_HASH_OPTS = { type: argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 } as const

/** Auth stateless: argon2, access JWT curto e refresh JWT longo. Tudo `static`, sem persistência. */
export class Auth {
  /** Nome do cookie que transporta o refresh token. */
  static readonly REFRESH_COOKIE_NAME = 'refresh_token'

  /** Path do cookie restrito às rotas de autenticação (menor superfície de envio). */
  static readonly REFRESH_COOKIE_PATH = '/auth'

  // --- Argon2 (hash de senhas) ---

  private static argonSecret(): Buffer {
    const secret = process.env.ARGON_TOKEN
    if (!secret || secret.length === 0) {
      throw new Error('Variável ARGON_TOKEN não definida')
    }
    return Buffer.from(secret)
  }

  /** Gera o hash argon2 de uma senha em texto puro. */
  static hashPassword(password: string) {
    return h(password, { ...ARGON_HASH_OPTS, secret: Auth.argonSecret() })
  }

  /** Confere uma senha em texto puro contra o hash armazenado. */
  static verifyPassword(digest: string, password: string) {
    return v(digest, password, { secret: Auth.argonSecret() })
  }

  // --- JWT (tokens Bearer de sessão) ---

  private static jwtSecret(): Uint8Array {
    const secret = process.env.JWT_SECRET
    if (!secret || secret.length === 0) {
      throw new Error('Variável JWT_SECRET não definida')
    }
    return new TextEncoder().encode(secret)
  }

  /** TTL do access JWT (`JWT_EXPIRES_IN`, padrão `15m`). */
  static accessTtl(): string {
    return process.env.JWT_EXPIRES_IN || '15m'
  }

  /** Assina um novo token Bearer para a sessão do usuário. */
  static async signAccess(user: { id: number; email: string }): Promise<string> {
    return new SignJWT({ email: user.email })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(String(user.id))
      .setJti(randomUUID())
      .setIssuedAt()
      .setExpirationTime(Auth.accessTtl())
      .sign(Auth.jwtSecret())
  }

  /** Valida um token Bearer e retorna o payload da sessão. Lança erro se inválido/expirado. */
  static async verifyAccess(token: string): Promise<SessionPayload & { iat?: number; exp?: number }> {
    const { payload } = await verify(token, Auth.jwtSecret(), { algorithms: ['HS256'] })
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

  /** Extrai `Bearer <token>` do header. `null` se ausente/malformado. */
  static parseBearer(header?: string | null): string | null {
    if (!header) return null
    const [scheme, ...rest] = header.split(' ')
    if (!scheme || scheme.toLowerCase() !== 'bearer') return null
    const token = rest.join(' ').trim()
    return token.length > 0 ? token : null
  }

  // --- Refresh token (JWT longo, stateless) ---

  /** TTL do refresh em segundos (env `REFRESH_TOKEN_EXPIRES_IN_DAYS`, padrão 30d, teto 365d). */
  static refreshTtl(): number {
    const raw = process.env.REFRESH_TOKEN_EXPIRES_IN_DAYS
    const days = raw !== undefined && raw !== '' ? Number(raw) : NaN
    if (!Number.isFinite(days)) return 30 * 24 * 60 * 60
    return Math.min(365, Math.max(1, Math.floor(days))) * 24 * 60 * 60
  }

  /** Assina um refresh token (JWT longo com `kind: 'refresh'`). */
  static async signRefresh(user: { id: number; email: string }): Promise<string> {
    const maxAgeSec = Auth.refreshTtl()
    return new SignJWT({ email: user.email, kind: 'refresh' })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(String(user.id))
      .setJti(randomUUID())
      .setIssuedAt()
      .setExpirationTime(Math.floor(Date.now() / 1000) + maxAgeSec)
      .sign(Auth.jwtSecret())
  }

  /** Valida o refresh e retorna a sessão. Rejeita access tokens (`kind` ausente). */
  static async verifyRefresh(token: string): Promise<SessionPayload & { iat?: number; exp?: number }> {
    const { payload } = await verify(token, Auth.jwtSecret(), { algorithms: ['HS256'] })
    const session = refreshPayloadSchema.parse(payload)
    const iat = payload.iat
    const exp = payload.exp
    return {
      sub: session.sub,
      email: session.email,
      ...(typeof iat === 'number' ? { iat } : {}),
      ...(typeof exp === 'number' ? { exp } : {}),
    }
  }

  // --- Cookies / headers de sessão ---

  // Lê um cookie do header `Cookie`. `null` se ausente, >8KB, vazio,
  // >256 chars ou duplicado com valores distintos.
  static parseCookie(header: string | undefined, name: string): string | null {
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

  // `Secure` fail-closed: omitido só com `COOKIE_SECURE=0` ou
  // `NODE_ENV` development/test (localhost sem HTTPS).
  private static secureCookies(): boolean {
    const flag = process.env.COOKIE_SECURE?.toLowerCase()
    if (flag === '0' || flag === 'false') return false
    const env = (process.env.NODE_ENV ?? 'production').toLowerCase()
    return env !== 'development' && env !== 'test'
  }

  /** Anti-cache (`no-store`) e anti-sniffing p/ respostas com token/sessão. */
  static secureHeaders(response: {
    setHeader: (name: string, value: string) => unknown
  }): void {
    response.setHeader('Cache-Control', 'no-store')
    response.setHeader('X-Content-Type-Options', 'nosniff')
  }

  // Cookie `HttpOnly; Secure; SameSite=Lax; Path=/auth` (Lax = anti-CSRF sem
  // quebrar SPA same-site). Via `setHeader`: `setCookie()` emite sem atributos.
  static refreshCookie(token: string, opts?: { maxAgeSec?: number }): string {
    const maxAgeSec = opts?.maxAgeSec ?? Auth.refreshTtl()
    const expires = new Date(Date.now() + maxAgeSec * 1000).toUTCString()
    return (
      `${Auth.REFRESH_COOKIE_NAME}=${encodeURIComponent(token)}` +
      `; Path=${Auth.REFRESH_COOKIE_PATH}` +
      `; Max-Age=${maxAgeSec}` +
      `; Expires=${expires}` +
      `; HttpOnly` +
      (Auth.secureCookies() ? `; Secure` : ``) +
      `; SameSite=Lax`
    )
  }
}

export default Auth
