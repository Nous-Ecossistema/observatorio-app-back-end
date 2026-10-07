import { Method } from "@asterflow/router";
import { applySessionSecurityHeaders } from "../../helpers/auth";
import { requireAuth } from "../../plugins/auth";

// `requireAuth` é `Middleware<..., string, AuthContext>` — atribuível ao `use`
// sem casts (o `Name` literal `'auth'` era o que quebrava a variância; ver
// nota em `src/plugins/auth/guards.ts`). O contexto flui tipado: `middleware`
// abaixo já é `AuthContext`, sem cast no handler.
export default Method.create(Method.GET, {
  use: [requireAuth]
})
  .
  .handler(({ middleware, response }) => {
    const { user } = middleware

    // Dados de sessão: nunca cacheáveis.
    applySessionSecurityHeaders(response)

    return response.success({
      message: 'Sessão válida',
      user,
    })
  })
