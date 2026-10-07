import { Method } from "@asterflow/router";
import z from "zod";
import User from "../../database/entity/User.entry";
import { Auth } from "../../helpers/auth";
import { Role } from "../../plugins/auth/roles";

const CONFLICT = 'Email ou nome de usuário já cadastrado'
// Sem símbolos nas bordas e sem repetição (`...`, `--`)
const USERNAME_RE = /^(?!.*[._-]{2})[A-Za-z0-9](?:[A-Za-z0-9._-]{1,28}[A-Za-z0-9])?$/

export default new Method(Method.POST, {
  schema: z.object({
    name: z.string().trim().min(2).max(100),
    username: z.string().trim().min(3).max(30).regex(USERNAME_RE, 'Username inválido'),
    email: z.string().trim().toLowerCase().email(),
    password: z.string().min(8).max(64),
    language: z.string().min(2).max(10).optional().default('pt-BR'),
  }),
  async handler({ schema: { name, username, email, password, language }, response }) {
    if (await User.findOneBy({ email }) ?? await User.findOneBy({ username })) {
      return response.badRequest({ message: CONFLICT })
    }

    const user = User.create({
      name,
      username,
      email,
      password: await Auth.hashPassword(password),
      role: Role.Admin,
      language,
    })
    try {
      await user.save()
    } catch (err) {
      if (err instanceof Error && /UNIQUE/i.test(err.message)) {
        return response.badRequest({ message: CONFLICT })
      }
      throw err
    }

    const token = await Auth.signAccess(user)
    const refreshToken = await Auth.signRefresh(user)
    const maxAgeSec = Auth.refreshTtl()

    response.setHeader('Set-Cookie', Auth.refreshCookie(refreshToken, { maxAgeSec }))
    Auth.secureHeaders(response)

    return response.created({
      message: 'Cadastro realizado com sucesso',
      token,
      expiresIn: Auth.accessTtl(),
    })
  }
})
