// server/utils/limite-peticiones.ts
// Limitación de peticiones en memoria (un único contenedor de la app).
// Caddy añade X-Forwarded-For con la IP real del cliente.

import type { H3Event } from 'h3'
import { RateLimiterMemory, RateLimiterRes } from 'rate-limiter-flexible'

const limitadores = new Map<string, RateLimiterMemory>()

function obtenerLimitador(nombre: string, puntos: number, segundos: number) {
  const clave = `${nombre}:${puntos}:${segundos}`
  let limitador = limitadores.get(clave)
  if (!limitador) {
    limitador = new RateLimiterMemory({ keyPrefix: nombre, points: puntos, duration: segundos })
    limitadores.set(clave, limitador)
  }
  return limitador
}

export function ipCliente(event: H3Event): string {
  return getRequestIP(event, { xForwardedFor: true }) || 'desconocida'
}

/**
 * Lanza un 429 si se supera el límite.
 * @param nombre  identificador del endpoint (p.ej. 'login')
 * @param puntos  peticiones permitidas en la ventana
 * @param segundos duración de la ventana
 * @param clave   clave adicional (por defecto la IP del cliente)
 */
export async function limitarPeticiones(
  event: H3Event,
  nombre: string,
  puntos: number,
  segundos: number,
  clave?: string,
): Promise<void> {
  const limitador = obtenerLimitador(nombre, puntos, segundos)
  try {
    await limitador.consume(clave ?? ipCliente(event))
  } catch (error) {
    if (error instanceof RateLimiterRes) {
      setResponseHeader(event, 'Retry-After', Math.ceil(error.msBeforeNext / 1000))
      throw createError({
        statusCode: 429,
        message: 'Demasiadas peticiones. Inténtalo de nuevo en unos minutos.',
      })
    }
    throw error
  }
}
