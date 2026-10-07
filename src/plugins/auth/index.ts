// Plugin auth: guards (`auth.requireAuth/role/permission`), chain methods
// `.role()/.permission()` e `app.auth` tipado via `.extends()`.

import { Plugin } from '@asterflow/plugin'
import {
  installGuards,
  permissionGuard,
  roleGuard,
  requireAuth,
} from './guards'
import { hasPermission, Permission, Role } from './roles'

installGuards()

/** API pública do plugin (também exposta como `app.auth` via `.extends()`). */
export const auth = {
  requireAuth,
  role: roleGuard,
  permission: permissionGuard,
  hasPermission,
} as const

export const authPlugin = Plugin.create({ name: 'auth' })
  .decorate('roles', Object.values(Role))
  .decorate('permissions', Object.values(Permission))
  .extends(() => ({ auth }))

export default authPlugin

export { hasPermission, isRole, ROLE_PERMISSIONS, Role, Permission } from './roles'
export type { RolesWithPermission } from './roles'
export {
  permissionGuard,
  roleGuard,
  requireAuth,
} from './guards'
export type {
  AuthContext,
  PermissionGuardContext,
  PermissionGuardMiddleware,
  RoleGuardContext,
  RoleGuardMiddleware,
} from './guards'
