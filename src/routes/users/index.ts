import { Method } from "@asterflow/router";
import User from "../../database/entity/User.entry";
import { applySessionSecurityHeaders } from "../../helpers/auth";
// Side-effect: instala `.role()` / `.permission()` no prototype de `Method`
// (precisa rodar antes da chamada abaixo; a ordem de avaliação dos módulos
// ES garante isso). Tipagem em `src/plugins/auth/auth-plugin.d.ts`.
import "../../plugins/auth";

// GET /users — lista todos os usuários. Restrita a `admin` (recriada após a
// remoção na fase 3: qualquer autenticado listando PII de todos era vazamento).
// `middleware.user.role` aqui é o literal `'admin'` (afunilado em tipo pelo
// `.role()` acima — se o guard for removido, o handler nem compila).
export default Method.create(Method.GET, {})
  .role('admin')
  .handler(async ({ middleware, response }) => {
    if (middleware.user.role !== 'admin') {
      // Inalcançável em runtime (o guard já barrou com 403); defesa em
      // profundidade caso a ordem dos middlewares seja alterada no futuro.
      return response.forbidden({ message: 'Permissão insuficiente' })
    }

    const users = await User.find()

    // PII: nunca cacheável; hash nunca sai do banco (`password` tem
    // `select: false`, e a destruturação blinda contra regressões).
    applySessionSecurityHeaders(response)

    return response.success({
      message: 'sucess',
      data: users.map(({ password: _password, ...user }) => user),
    })
  })
