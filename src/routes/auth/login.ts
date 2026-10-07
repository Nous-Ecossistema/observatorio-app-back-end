import { Method } from "@asterflow/router";
import z from "zod";
import User from "../../database/entity/User.entry";
import { applySessionSecurityHeaders, buildRefreshCookie, enforceRefreshSessionCap, getJwtExpiresIn, getRefreshTokenMaxAgeSec, hashPassword, insertRefreshToken, jwtSign, purgeExpiredRefreshTokens, verifyPassword } from "../../helpers/auth";

export default new Method('post', {
  schema: z.object({
    email: z.string().trim().toLowerCase().email(),
    password: z.string().min(8).max(64)
  }),
  async handler({ schema: { email, password }, response }) {
    // Normalização explícita no handler: o router repassa o body cru
    // (transforms do zod não são aplicados ao objeto do handler).
    const normEmail = email.trim().toLowerCase()

    // `password` tem select:false — trazido explicitamente só aqui.
    const user = await User.createQueryBuilder('user')
      .addSelect('user.password')
      .where('user.email = :email', { email: normEmail })
      .getOne()
    if (!user) {
      // Trabalho dummy (1 hash ≈ 1 verify): email inexistente custa o mesmo
      // que senha errada, sem virar oráculo de timing.
      await hashPassword(password)
      return response.unauthorized({ message: 'Email ou senha inválidos' })
    }

    if (!await verifyPassword(user.password, password)) {
      return response.unauthorized({ message: 'Email ou senha inválidos' })
    }

    const token = await jwtSign(user)

    const maxAgeSec = getRefreshTokenMaxAgeSec()
    const refreshToken = await insertRefreshToken(user.id, maxAgeSec)
    try {
      await purgeExpiredRefreshTokens()
      await enforceRefreshSessionCap(user.id)
    } catch {
      // Melhor esforço — nunca quebra o login.
    }

    // Header manual: `setCookie()` emitiria `nome=valor` sem atributos.
    response.setHeader('Set-Cookie', buildRefreshCookie(refreshToken, { maxAgeSec }))
    applySessionSecurityHeaders(response)

    return response.success({
      message: 'Login realizado com sucesso',
      token,
      tokenType: 'Bearer',
      expiresIn: getJwtExpiresIn(),
    })
  }
})
