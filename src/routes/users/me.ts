import { Method } from "@asterflow/router";
import { Auth } from "../../helpers/auth";
import { requireAuth } from "../../plugins/auth";

export default Method.create(Method.GET, { use: [requireAuth] })
  .handler(({ middleware, response }) => {
    const { user } = middleware

    Auth.secureHeaders(response)

    return response.success({
      message: 'Sessão válida',
      user,
    })
  })
