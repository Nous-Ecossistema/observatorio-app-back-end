// Guards Bearer + RBAC: validam o access JWT e injetam `{ user, session }`.
// `Name = string` (não `'auth'`): o `Middleware` do framework é invariante no nome.

import type { Responders, AsterResponse } from "@asterflow/response";
import { MethodClass, Middleware, type AnySchema, type MiddlewareOptions } from "@asterflow/router";
import User from "../../database/entity/User.entry";
import { Auth, type SessionPayload } from "../../helpers/auth";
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

/** Núcleo dos guards: autentica e autoriza sem casts. */
async function verifyRequest(
  args: {
    request: { getHeaders(): Record<string, string> }
    response: Pick<AsterResponse<Responders>, 'unauthorized' | 'forbidden'>
    next: (params: AuthContext) => MiddlewareOptions<Responders, AnySchema, string, AuthContext>
  },
  require?: GuardRequirement,
): Promise<GuardResult> {
  const { request, response, next } = args

  const token = Auth.parseBearer(request.getHeaders()['authorization'])
  if (!token) {
    return response.unauthorized({ message: INVALID })
  }

  try {
    const payload = await Auth.verifyAccess(token)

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
    return verifyRequest(args)
  },
})

/** Factory p/ `use: [...]`: exige o papel exato. */
export function roleGuard<R extends Role>(role: R): RoleGuardMiddleware<R> {
  return new Middleware<Responders, AnySchema, string, RoleGuardContext<R>>({
    name: 'auth',
    async onRun(args) {
      return verifyRequest(args, { role })
    },
  })
}

/** Factory p/ `use: [...]`: exige que o papel detenha a permissão. */
export function permissionGuard<P extends Permission>(permission: P): PermissionGuardMiddleware<P> {
  return new Middleware<Responders, AnySchema, string, PermissionGuardContext<P>>({
    name: 'auth',
    async onRun(args) {
      return verifyRequest(args, { permission })
    },
  })
}

// `.role()`/`.permission()` no prototype (via `Object.assign`, sem casts);
// tipagem estrita em `auth-plugin.d.ts`.

export function installGuards(): void {
  const proto = MethodClass.prototype
  if (typeof proto.role === 'function' && typeof proto.permission === 'function') return
  // `Object.assign` evita provar o retorno genérico do `.d.ts` na impl;
// o contrato estrito continua valendo via `auth-plugin.d.ts`.
  Object.assign(proto, {
    role(this: MethodClass<any>, role: Role) {
      this.use = [...(this.use ?? []), roleGuard(role)]
      return this.extend({ auth: { role } }, { auth: { role } })
    },
    permission(this: MethodClass<any>, permission: Permission) {
      this.use = [...(this.use ?? []), permissionGuard(permission)]
      return this.extend({ auth: { permission } }, { auth: { permission } })
    },
  })
}
