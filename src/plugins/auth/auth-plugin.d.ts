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
