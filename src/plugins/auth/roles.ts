// RBAC — fonte única de verdade de papéis e permissões do authPlugin.
//
// - `ROLES`: papéis possíveis de `User.role` (coluna `varchar`, default 'user').
// - `ROLE_PERMISSIONS`: o que cada papel pode fazer. `satisfies Record<Role, ...>`
//   torna a exaustividade verificada pelo compilador: adicionar um papel em
//   `ROLES` sem mapeá-lo aqui quebra o `tsc`.
// - `Permission` é DERIVADO do mapa (união de todas as permissões concedidas),
//   então nunca existe permissão "solta" sem papel que a conceda.

export const ROLES = ['user', 'admin'] as const

export type Role = (typeof ROLES)[number]

export const ROLE_PERMISSIONS = {
  user: ['users:read'],
  admin: ['users:read', 'users:list'],
} as const satisfies Record<Role, readonly string[]>

export type Permission = (typeof ROLE_PERMISSIONS)[Role][number]

/** Papéis que detêm `P` — usado para afunilar `middleware.user.role` no `.d.ts`. */
export type RolesWithPermission<P extends Permission> = {
  [R in Role]: P extends (typeof ROLE_PERMISSIONS)[R][number] ? R : never
}[Role]

/** `true` se `role` concede `permission`. Leitura pura do mapa acima. */
export function hasPermission(role: Role, permission: Permission): boolean {
  return (ROLE_PERMISSIONS[role] as readonly string[]).includes(permission)
}

/** Guarda de tipo p/ valores vindos do banco/env: só aceita literais de `ROLES`. */
export function isRole(value: unknown): value is Role {
  return typeof value === 'string' && (ROLES as readonly string[]).includes(value)
}
