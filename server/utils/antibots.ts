// server/utils/antibots.ts
// Protección de formularios públicos contra envíos automáticos (scripts, bots, agentes).
// Gratuita y sin terceros: ALTCHA (prueba de trabajo, sin cookies ni rastreo) +
// tiempo mínimo firmado + reto de un solo uso. El honeypot y los límites de
// peticiones se aplican en cada endpoint.

import { createHash } from 'node:crypto'
import { createChallenge, randomInt, verifySolution, CappedMap } from 'altcha-lib'
import type { Challenge, Payload } from 'altcha-lib'
import { deriveKey } from 'altcha-lib/algorithms/pbkdf2'

/** Segundos mínimos entre pedir el reto y enviar el formulario (una persona tarda más). */
export const SEGUNDOS_MINIMOS_FORMULARIO = 4
/** Validez del reto: tiempo máximo para rellenar el formulario. */
const MINUTOS_VALIDEZ_RETO = 30

// Retos ya usados: impide reutilizar una solución válida para enviar muchos mensajes
const retosUsados = new CappedMap<string, number>({ maxSize: 10_000 })

/** Secretos HMAC derivados de NUXT_SESSION_PASSWORD: no hace falta configurar nada más. */
function secretos() {
  const base = process.env.NUXT_SESSION_PASSWORD
  if (!base || base.length < 32) {
    throw createError({ statusCode: 503, message: 'Formulario no disponible temporalmente' })
  }
  const derivar = (uso: string) => createHash('sha256').update(`altcha:${uso}:${base}`).digest('hex')
  return { hmacSignatureSecret: derivar('firma'), hmacKeySignatureSecret: derivar('clave') }
}

export async function crearRetoAntibots(): Promise<Challenge> {
  return createChallenge({
    algorithm: 'PBKDF2/SHA-256',
    // Coste moderado: ~1 s en un móvil medio (se resuelve mientras se escribe).
    // La protección principal es el tiempo mínimo firmado + un solo uso + límites por IP.
    cost: 2_000,
    counter: randomInt(3_000, 6_000),
    deriveKey,
    expiresAt: new Date(Date.now() + MINUTOS_VALIDEZ_RETO * 60_000),
    // Firmado junto al reto: el cliente no puede falsear cuándo se abrió el formulario
    data: { emitidoEn: Date.now() },
    ...secretos(),
  })
}

/**
 * Verifica la solución enviada por el widget (base64 de {challenge, solution}).
 * Lanza 400 si falta, es falsa, ha caducado, se ha reutilizado o llega demasiado rápido.
 */
export async function verificarRetoAntibots(payloadBase64: unknown, ahora = Date.now()): Promise<void> {
  const rechazar = (motivo: string): never => {
    throw createError({ statusCode: 400, message: motivo })
  }

  if (typeof payloadBase64 !== 'string' || !payloadBase64 || payloadBase64.length > 10_000) {
    rechazar('Completa la verificación antes de enviar')
  }

  let payload: Payload
  try {
    payload = JSON.parse(Buffer.from(payloadBase64 as string, 'base64').toString('utf8'))
  } catch {
    return rechazar('Verificación no válida')
  }
  if (!payload?.challenge?.parameters || !payload.challenge.signature || !payload.solution) {
    rechazar('Verificación no válida')
  }

  const resultado = await verifySolution({
    challenge: payload.challenge as Challenge,
    solution: payload.solution,
    deriveKey,
    ...secretos(),
  })
  if (resultado.expired) rechazar('La verificación ha caducado. Recarga la página e inténtalo de nuevo')
  if (!resultado.verified) rechazar('Verificación no válida')

  const emitidoEn = Number(payload.challenge.parameters.data?.emitidoEn)
  if (!Number.isFinite(emitidoEn) || ahora - emitidoEn < SEGUNDOS_MINIMOS_FORMULARIO * 1000) {
    rechazar('Envío demasiado rápido. Revisa el formulario y vuelve a intentarlo')
  }

  // Un solo uso (atómico). En memoria: tras un reinicio caduca igualmente a los 30 min
  if (!retosUsados.setIfAbsent(payload.challenge.signature!, ahora)) {
    rechazar('Esta verificación ya se ha usado. Recarga la página')
  }
}

/** Heurística de spam: demasiados enlaces o texto típico de spam. */
export function pareceSpam(texto: string): boolean {
  const enlaces = texto.match(/https?:\/\/|www\./gi)?.length ?? 0
  return enlaces > 3 || /\[url=|<a\s+href/i.test(texto)
}
