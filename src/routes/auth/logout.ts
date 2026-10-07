import { Method } from "@asterflow/router";
import { buildClearedRefreshCookie, revokeRefreshFamily } from "../../helpers/auth";
import { requireAuth } from "../../plugins/auth";

export default Method.create(Method.POST, {
  use: [requireAuth]
})
  .handler(async ({ middleware, response }) => {
    const { user } = middleware

    await revokeRefreshFamily(user.id)

    // Header manual: `setCookie()` emitiria `nome=valor` sem atributos.
    response.setHeader('Set-Cookie', buildClearedRefreshCookie())

    return response.success({ message: 'Logout realizado com sucesso' })
  })
