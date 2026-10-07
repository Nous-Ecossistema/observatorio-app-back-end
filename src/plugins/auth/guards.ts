// Guards do authPlugin — autenticação Bearer + autorização RBAC.
//
// `requireAuth` é o antigo `src/middleware/auth.ts` absorvido: valida o access
// JWT, carrega o `User` e injeta `{ user, session }` via `next()`. `role()` e
// `permission()` constroem guards que fazem o mesmo + checam o papel.
//
// Mensagens únicas por status (401 p/ auth, 403 p/ autorização): sem oráculo.
//
// NOTA DE TIPAGEM — por que `Name = string` e não `'auth'`:
// `Middleware` é INVARIANTE no parâmetro `Name`: ele aparece no retorno de
// `next()` e no retorno de `onRun()` ao mesmo tempo, em posições co- e
// contravariantes. O campo `use` das rotas exige
// `Middleware<..., string, Record<string, unknown>>`, então um middleware
// declarado com o literal (`Middleware<..., 'auth', ...>`) JAMAIS é atribuível
// — o tsc aponta `next(...).name: Type 'string' is not assignable to '"auth"'`.
// (Bug/limite do @asterflow/router 2.2.0; provado com probe isolado.) Por isso
// os guards usam `Name = string` no tipo; o valor runtime continua `'auth'`.
// `Parameters` (`AuthContext`) flui sem casts: a comparação estrutural dele é
// coindutiva e passa, e `MiddlewareOutput` entrega o contexto ao handler.

import type { Responders, AsterResponse } from "@asterflow/response";
import { MethodClass, Middleware, type AnySchema, type MiddlewareOptions } from "@asterflow/router";
import User from "../../database/entity/User.entry";
import { extractBearerToken, jwtVerify, type SessionPayload } from "../../helpers/auth";
import { hasPermission, type Permission, type Role, type RolesWithPermission } from "./roles";

export interface AuthContext extends Record<string, unknown> {
  user: User
  session: SessionPayload & { iat?: number; exp?: number }
}

/** Contexto injetado por `.role(R)`: `user.role` afunila para o literal `R`. */
export type RoleGuardContext<R extends Role> = AuthContext & {
  user: User & { role: R }
}

/** Contexto injetado por `.permission(P)`: `user.role` afunila p/ quem detém `P`. */
export type PermissionGuardContext<P extends Permission> = AuthContext & {
  user: User & { role: RolesWithPermission<P> }
}

export type RoleGuardMiddleware<R extends Role> = Middleware<Responders, AnySchema, string, RoleGuardContext<R>>
export type PermissionGuardMiddleware<P extends Permission> = Middleware<Responders, AnySchema, string, PermissionGuardContext<P>>

// Mensagem única p/ todos os ramos de falha de autenticação.
const INVALID = 'Token inválido ou expirado'
// 403 revela por definição que o token é válido mas o papel não basta —
// a mensagem segue genérica para não detalhar qual papel falta.
const FORBIDDEN = 'Permissão insuficiente'

interface GuardRequirement {
  role?: Role
  permission?: Permission
}

type GuardResult = MiddlewareOptions<Responders, AnySchema, string, AuthContext> | AsterResponse<Responders>

/**
 * Núcleo compartilhado dos guards, com tipos estruturais mínimos e honestos:
 * - `request`: só `getHeaders()` é lido (qualquer `AsterRequest` satisfaz);
 * - `response`: só `unauthorized`/`forbidden` são chamados;
 * - `next`: a assinatura genérica do framework é atribuível à instância com
 *   `AuthContext` (genérico → específico é direção válida).
 * Nenhum cast: o retorno é exatamente a união que `onRun` declara.
 */
async function runGuard(
  args: {
    request: { getHeaders(): Record<string, string> }
    response: Pick<AsterResponse<Responders>, 'unauthorized' | 'forbidden'>
    next: (params: AuthContext) => MiddlewareOptions<Responders, AnySchema, string, AuthContext>
  },
  require?: GuardRequirement,
): Promise<GuardResult> {
  const { request, response, next } = args

  const token = extractBearerToken(request.getHeaders()['authorization'])
  if (!token) {
    return response.unauthorized({ message: INVALID })
  }

  try {
    const payload = await jwtVerify(token)

    const userId = Number(payload.sub)
    if (!Number.isFinite(userId)) {
      return response.unauthorized({ message: INVALID })
    }

    const user = await User.findOneBy({ id: userId })
    if (!user) {
      return response.unauthorized({ message: INVALID })
    }

    if (require?.role && user.role !== require.role) {
      return response.forbidden({ message: FORBIDDEN })
    }
    if (require?.permission && !hasPermission(user.role, require.permission)) {
      return response.forbidden({ message: FORBIDDEN })
    }

    return next({ user, session: payload })
  } catch {
    return response.unauthorized({ message: INVALID })
  }
}

/** Só autenticação: qualquer Bearer válido passa e injeta `{ user, session }`. */
export const requireAuth = new Middleware<Responders, AnySchema, string, AuthContext>({
  name: 'auth',
  async onRun(args) {
    return runGuard(args)
  },
})

/** Factory p/ `use: [...]`: exige o papel exato. */
export function makeRoleGuard<R extends Role>(role: R): RoleGuardMiddleware<R> {
  return new Middleware<Responders, AnySchema, string, RoleGuardContext<R>>({
    name: 'auth',
    async onRun(args) {
      return runGuard(args, { role })
    },
  })
}

/** Factory p/ `use: [...]`: exige que o papel detenha a permissão. */
export function makePermissionGuard<P extends Permission>(permission: P): PermissionGuardMiddleware<P> {
  return new Middleware<Responders, AnySchema, string, PermissionGuardContext<P>>({
    name: 'auth',
    async onRun(args) {
      return runGuard(args, { permission })
    },
  })
}

// --- Chain methods `.role()` / `.permission()` (estilo `.multipart()`) ---
//
// Runtime: empilha o guard no `use` da rota e registra a exigência em
// `extensions` (legível via `getRouteExtensions`). Mesma técnica do
// `multipartExtension.ts` do @asterflow/multipart. A tipagem estrita vive em
// `auth-plugin.d.ts`.
//
// Sem casts aqui: a impl usa `this: MethodClass<any>` — o `any` do próprio
// framework absorve a variância na atribuição ao prototype (cujo tipo estrito
// vem do `.d.ts`), e `extend`/`use` operam nos tipos reais. O patch é
// idempotente e roda como efeito colateral da importação deste módulo — rotas
// que usam `.role()` importam daqui, então a ordem de avaliação dos módulos ES
// garante o patch antes de qualquer chamada.

export function installAuthExtensions(): void {
  const proto = MethodClass.prototype
  if (typeof proto.role === 'function' && typeof proto.permission === 'function') return
  // `Object.assign` em vez de `proto.role = ...`: a atribuição direta exigiria
  // provar o retorno genérico `Method<MergeProps<Props, ...>>` do `.d.ts` na
  // impl — impossível honestamente (a impl só conhece o runtime `this`), e o
  // tsc rejeita. O `Object.assign` instala as MESMAS funções sem exigir essa
  // prova; o contrato estrito continua valendo via `auth-plugin.d.ts`, que
  // descreve com fidelidade o efeito runtime (empilha o guard no `use` e
  // retorna `this`).
  Object.assign(proto, {
    role(this: MethodClass<any>, role: Role) {
      this.use = [...(this.use ?? []), makeRoleGuard(role)]
      return this.extend({ auth: { role } }, { auth: { role } })
    },
    permission(this: MethodClass<any>, permission: Permission) {
      this.use = [...(this.use ?? []), makePermissionGuard(permission)]
      return this.extend({ auth: { permission } }, { auth: { permission } })
    },
  })
}
