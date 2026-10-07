// POST /auth/refresh — renova a sessão a partir do cookie `refresh_token`.
//
// Threat model: o access JWT é curto (≤1h) e stateless; a continuidade da
// sessão depende deste refresh token opaco e stateful (só o hash SHA-256 vive
// no banco). Cada uso válido ROTACIONA o token via um único UPDATE condicional
// (`WHERE revokedAt IS NULL` + `affected === 1`): só um uso concorrente vence;
// o perdedor cai no ramo de reuso e dispara a detecção de roubo, sem bifurcar
// a cadeia. Transação SQL completa foi dispensada de propósito: com ActiveRecord
// ela exigiria reescrever o handler p/ `manager.getRepository()` (TypeORM
// 1.1.1 + sql.js), e a janela residual (crash entre o UPDATE e o INSERT do
// sucessor) é só disponibilidade — força re-login, nunca reutilização. O teto
// de 20 sessões/usuário limita o dano dessa janela.
// Reuso de um token já rotacionado indica roubo (o atacante replayou um token
// que o dono legítimo já consumiu) → revoga-se TODA a família de refresh
// tokens do usuário. Reuso de um token revogado por logout (sem sucessor) é
// apenas 401, sem revogação em cascata. Mensagens de erro são genéricas para
// não virar oráculo (não revela se o hash existe no banco).

import { Method } from "@asterflow/router";
import { IsNull } from "typeorm";
import RefreshToken from "../../database/entity/RefreshToken.entry";
import User from "../../database/entity/User.entry";
import {
  applySessionSecurityHeaders,
  buildRefreshCookie,
  enforceRefreshSessionCap,
  generateRefreshToken,
  getJwtExpiresIn,
  getRefreshTokenMaxAgeSec,
  hashRefreshToken,
  insertRefreshToken,
  jwtSign,
  parseCookieHeader,
  purgeExpiredRefreshTokens,
  revokeRefreshFamily,
  REFRESH_COOKIE_NAME,
} from "../../helpers/auth";

// Mensagem única para todos os casos de falha: sem oráculo.
const INVALID = 'Refresh token inválido ou expirado'

function asDate(value: Date | string): Date {
  return value instanceof Date ? value : new Date(value)
}

export default new Method('post', {
  async handler({ request, response }) {
    const raw = parseCookieHeader(request.getHeaders()['cookie'], REFRESH_COOKIE_NAME)
    if (!raw) return response.unauthorized({ message: INVALID })

    const tokenHash = hashRefreshToken(raw)
    const row = await RefreshToken.findOneBy({ tokenHash })
    if (!row) return response.unauthorized({ message: INVALID })

    const now = new Date()

    // Revogação ANTES da expiração: reuso de token rotacionado — mesmo que já
    // expirado — é sinal de roubo e derruba a família (forense preservada em
    // vez de destruída pelo ramo de expiração).
    if (row.revokedAt) {
      if (row.replacedByHash) {
        // Token já rotacionado sendo reusado = suspeita de roubo:
        // derruba todas as sessões de refresh ativas do usuário.
        await revokeRefreshFamily(row.userId, now)
      }
      return response.unauthorized({ message: INVALID })
    }

    if (asDate(row.expiresAt).getTime() <= now.getTime()) {
      await row.remove()
      return response.unauthorized({ message: INVALID })
    }

    const user = await User.findOneBy({ id: row.userId })
    if (!user) {
      await RefreshToken.delete({ userId: row.userId })
      return response.unauthorized({ message: INVALID })
    }

    // Rotação com guarda atômica: o UPDATE condicional só afeta a linha se ela
    // ainda estiver ativa. Uso concorrente do mesmo token encontra a linha já
    // revogada (com sucessor) e cai na detecção de roubo acima.
    const next = generateRefreshToken()
    const nextHash = hashRefreshToken(next)
    const rotated = await RefreshToken.update(
      { tokenHash, revokedAt: IsNull() },
      { revokedAt: now, replacedByHash: nextHash },
    )
    if (!rotated.affected) {
      const current = await RefreshToken.findOneBy({ tokenHash })
      if (current?.revokedAt && current.replacedByHash) {
        await revokeRefreshFamily(current.userId, now)
      }
      return response.unauthorized({ message: INVALID })
    }

    const maxAgeSec = getRefreshTokenMaxAgeSec()
    const inserted = await insertRefreshToken(user.id, maxAgeSec, next)
    if (inserted !== next) {
      // Retry por colisão de hash trocou o sucessor: mantém a cadeia íntegra.
      await RefreshToken.update({ tokenHash }, { replacedByHash: hashRefreshToken(inserted) })
    }
    try {
      await purgeExpiredRefreshTokens()
      await enforceRefreshSessionCap(user.id)
    } catch {
      // Poda/teto são melhor esforço — nunca quebram o refresh.
    }

    const token = await jwtSign(user)

    // Header manual: `setCookie()` emitiria `nome=valor` sem atributos.
    response.setHeader('Set-Cookie', buildRefreshCookie(inserted, { maxAgeSec }))
    applySessionSecurityHeaders(response)

    return response.success({
      message: 'Token atualizado com sucesso',
      token,
      tokenType: 'Bearer',
      expiresIn: getJwtExpiresIn(),
    })
  }
})
