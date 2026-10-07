// authPlugin — autenticação Bearer + autorização RBAC como plugin AsterFlow.
//
// Uso em `src/index.ts`:
//   import authPlugin, { auth } from './plugins/auth'
//   new AsterFlow(...).use(authPlugin).use(fsRoutingPlugin, { routes }) ...
//
// O que o plugin entrega:
// - Guards: `auth.requireAuth`, `auth.role('admin')`, `auth.permission('x')`
//   (factories de `Middleware` p/ `use: [...]`).
// - Chain methods `.role('')` / `.permission('')` em todo `new Method` /
//   `Method.create` (instalados abaixo como efeito colateral da importação —
//   mesma técnica do `installExtension()` do @asterflow/multipart — e tipados
//   em `auth-plugin.d.ts`).
// - `app.auth` tipado via `.extends()` (mesmas factories + `hasPermission`).

import { Plugin } from '@asterflow/plugin'
import {
  installAuthExtensions,
  makePermissionGuard,
  makeRoleGuard,
  requireAuth,
} from './guards'
import { hasPermission } from './roles'

installAuthExtensions()

/** API pública do plugin (também exposta como `app.auth` via `.extends()`). */
export const auth = {
  requireAuth,
  role: makeRoleGuard,
  permission: makePermissionGuard,
  hasPermission,
} as const

export const authPlugin = Plugin.create({ name: 'auth' })
  .decorate('roles', ['user', 'admin'] as const)
  .decorate('permissions', ['users:read', 'users:list'] as const)
  .extends(() => ({ auth }))

export default authPlugin

export { hasPermission, isRole, ROLE_PERMISSIONS, ROLES } from './roles'
export type { Permission, Role, RolesWithPermission } from './roles'
export {
  makePermissionGuard,
  makeRoleGuard,
  requireAuth,
} from './guards'
export type {
  AuthContext,
  PermissionGuardContext,
  PermissionGuardMiddleware,
  RoleGuardContext,
  RoleGuardMiddleware,
} from './guards'
