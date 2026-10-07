import { Method } from "@asterflow/router";
import z from "zod";
import User from "../../database/entity/User.entry";
import { Auth } from "../../helpers/auth";

export default new Method(Method.POST, {
  schema: z.object({
    email: z.string().trim().toLowerCase().email(),
    password: z.string().min(8).max(64)
  }),
  async handler({ schema: { email, password }, response }) {
    const user = await User.createQueryBuilder('user')
      .addSelect('user.password')
      .where('user.email = :email', { email })
      .getOne()

    if (!user) return response.unauthorized({ message: 'Email ou senha inválidos' })

    if (!await Auth.verifyPassword(user.password, password)) {
      return response.unauthorized({ message: 'Email ou senha inválidos' })
    }

    const token = await Auth.signAccess(user)
    const refreshToken = await Auth.signRefresh(user)
    const maxAgeSec = Auth.refreshTtl()

    response.setHeader('Set-Cookie', Auth.refreshCookie(refreshToken, { maxAgeSec }))
    Auth.secureHeaders(response)

    return response.success({
      message: 'Login realizado com sucesso',
      token,
      expiresIn: Auth.accessTtl(),
    })
  }
})
