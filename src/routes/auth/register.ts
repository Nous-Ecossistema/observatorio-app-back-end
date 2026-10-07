import { Method } from "@asterflow/router";
import z from "zod";
import User from "../../database/entity/User.entry";
import { applySessionSecurityHeaders, buildRefreshCookie, enforceRefreshSessionCap, getJwtExpiresIn, getRefreshTokenMaxAgeSec, hashPassword, insertRefreshToken, jwtSign, purgeExpiredRefreshTokens } from "../../helpers/auth";

// Mensagem única para email OU username em conflito: sem oráculo de enumeração.
const CONFLICT = 'Email ou nome de usuário já cadastrado'

// Sem símbolos nas bordas e sem repetição (`...`, `--`), p/ barrar degenerados.
const USERNAME_RE = /^(?!.*[._-]{2})[A-Za-z0-9](?:[A-Za-z0-9._-]{1,28}[A-Za-z0-9])?$/

export default new Method('post', {
  schema: z.object({
    name: z.string().trim().min(2).max(100),
    username: z.string().trim().min(3).max(30).regex(USERNAME_RE, 'Username inválido'),
    email: z.string().trim().toLowerCase().email(),
    password: z.string().min(8).max(64),
    language: z.string().min(2).max(10).optional().default('pt-BR'),
  }),
  async handler({ schema: { name, username, email, password, language }, response }) {
    // Normalização explícita no handler: o router repassa o body cru
    // (transforms do zod não são aplicados ao objeto do handler).
    const normName = name.trim()
    const normUsername = username.trim()
    const normEmail = email.trim().toLowerCase()

    if (await User.findOneBy({ email: normEmail }) ?? await User.findOneBy({ username: normUsername })) {
      return response.badRequest({ message: CONFLICT })
    }

    const user = User.create({
      name: normName,
      username: normUsername,
      email: normEmail,
      password: await hashPassword(password),
      // Papel mínimo fixo: `role` do body (se enviado) é ignorado pelo schema
      // e nunca chega aqui — promoção só via seed dev ou SQL manual.
      role: 'user',
      language,
    })
    try {
      await user.save()
    } catch (err) {
      // Corrida entre o check acima e o INSERT (ou normalização legada):
      // UNIQUE estoura aqui — mesma mensagem genérica, sem 500 com internos.
      if (err instanceof Error && /UNIQUE/i.test(err.message)) {
        return response.badRequest({ message: CONFLICT })
      }
      throw err
    }

    const token = await jwtSign(user)

    const maxAgeSec = getRefreshTokenMaxAgeSec()
    const refreshToken = await insertRefreshToken(user.id, maxAgeSec)
    try {
      await purgeExpiredRefreshTokens()
      await enforceRefreshSessionCap(user.id)
    } catch {
      // Poda/teto são melhor esforço — nunca quebram o cadastro.
    }

    // Header manual: `setCookie()` emitiria `nome=valor` sem atributos.
    response.setHeader('Set-Cookie', buildRefreshCookie(refreshToken, { maxAgeSec }))
    applySessionSecurityHeaders(response)

    return response.created({
      message: 'Cadastro realizado com sucesso',
      token,
      tokenType: 'Bearer',
      expiresIn: getJwtExpiresIn(),
    })
  }
})
