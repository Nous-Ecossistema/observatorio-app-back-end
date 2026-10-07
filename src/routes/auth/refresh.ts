import { Method } from "@asterflow/router";
import User from "../../database/entity/User.entry";
import { Auth } from "../../helpers/auth";

const INVALID = 'Refresh token inválido ou expirado'

export default new Method(Method.POST, {
  async handler({ request, response }) {
    const raw = Auth.parseCookie(request.getHeaders()['cookie'], Auth.REFRESH_COOKIE_NAME)
    if (!raw) return response.unauthorized({ message: INVALID })

    let session;
    try {
      session = await Auth.verifyRefresh(raw)
    } catch {
      return response.unauthorized({ message: INVALID })
    }

    const userId = Number(session.sub)
    if (!Number.isFinite(userId)) return response.unauthorized({ message: INVALID })

    const user = await User.findOneBy({ id: userId })
    if (!user) return response.unauthorized({ message: INVALID })

    const token = await Auth.signAccess(user)
    const refreshToken = await Auth.signRefresh(user)
    const maxAgeSec = Auth.refreshTtl()

    response.setHeader('Set-Cookie', Auth.refreshCookie(refreshToken, { maxAgeSec }))
    Auth.secureHeaders(response)

    return response.success({
      message: 'Token atualizado com sucesso',
      token,
      expiresIn: Auth.accessTtl(),
    })
  }
})
