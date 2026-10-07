// Enums de string (valor = texto no banco, legível e estável).
// `ROLE_PERMISSIONS` é exaustivo: novo `Role` sem mapeamento quebra o `tsc`.

export enum Role {
  User = 'user',
  Admin = 'admin',
}

export enum Permission {
  UsersRead = 'users:read',
  UsersList = 'users:list',
}

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  [Role.User]: [Permission.UsersRead],
  [Role.Admin]: [Permission.UsersRead, Permission.UsersList],
}

/** Papéis que detêm `P` — usado para afunilar `middleware.user.role` no `.d.ts`. */
export type RolesWithPermission<P extends Permission> = {
  [R in Role]: P extends (typeof ROLE_PERMISSIONS)[R][number] ? R : never
}[Role]

/** `true` se `role` concede `permission`. Leitura pura do mapa acima. */
export function hasPermission(role: Role, permission: Permission): boolean {
  return (ROLE_PERMISSIONS[role] as readonly Permission[]).includes(permission)
}

/** Guarda de tipo p/ valores vindos do banco/env: só aceita membros de `Role`. */
export function isRole(value: unknown): value is Role {
  return typeof value === 'string' && (Object.values(Role) as string[]).includes(value)
}
