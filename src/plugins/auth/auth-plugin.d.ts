// Tipagem ambiente dos chain methods `.role()` / `.permission()` do authPlugin.
//
// Mesma técnica do `@asterflow/multipart` (`types/asterflow.d.ts`): declaration
// merging sobre `MethodClass` do `@asterflow/router`. Por ser `declare module`,
// vale para TODO `new Method` / `Method.create` do projeto sem import explícito.
//
// O que cada método garante em tipo:
// - `.role('admin')`: só literais de `Role` compilam; `middleware.user.role`
//   afunila para o literal exigido.
// - `.permission('users:list')`: só chaves de `Permission` compilam;
//   `middleware.user.role` afunila para os papéis que detêm a permissão
//   (`RolesWithPermission`), então `if (user.role === ...)` fora do conjunto
//   nem compila como alcançável.
// - `handler` pendente (`Method.create` antes de `.handler()`) é preservado
//   pelo mesmo truque condicional do multipart.
//
// NOTA: `Router.builder` / `RouteMethodBuilder` NÃO ganham chain methods de
// propósito — o framework não tem slot de `use` por método nesse builder
// (só `use` no nível do Router, que vale p/ todos os métodos), então um
// `.role()` ali seria mentira tipada. Em Routers, use `use: [auth.role('x')]`
// no nível do builder — sem casts (provado por teste de tipos).
// (`new Router({ use: [...] })` direto tem limitação de inferência
// PRÉ-EXISTENTE no framework — falha com qualquer middleware, até trivial —
// por isso o exemplo oficial só usa `Router.builder`.)

import type {
  DefaultMethodProps,
  MergeProps,
  Method,
  MethodProps,
} from '@asterflow/router'
import type {
  PermissionGuardContext,
  PermissionGuardMiddleware,
  RoleGuardContext,
  RoleGuardMiddleware,
} from './guards'
import type { Permission, Role } from './roles'

declare module '@asterflow/router' {
  interface MethodClass<Props extends MethodProps = DefaultMethodProps> {
    role<R extends Role>(
      role: R
    ): Method<
      MergeProps<
        Props,
        {
          middlewares: [...Props['middlewares'], RoleGuardMiddleware<R>]
          context: Props['context'] & RoleGuardContext<R>
          handler: Props['handler'] extends undefined ? undefined : any
        }
      >
    >

    permission<P extends Permission>(
      permission: P
    ): Method<
      MergeProps<
        Props,
        {
          middlewares: [...Props['middlewares'], PermissionGuardMiddleware<P>]
          context: Props['context'] & PermissionGuardContext<P>
          handler: Props['handler'] extends undefined ? undefined : any
        }
      >
    >
  }
}

// Re-export para que `tsc` considere este arquivo parte do programa mesmo sem
// importadores de valor (types-only); também documenta o contrato público.
export type { PermissionGuardContext, PermissionGuardMiddleware, RoleGuardContext, RoleGuardMiddleware } from './guards'
export type { Permission, Role, RolesWithPermission } from './roles'
