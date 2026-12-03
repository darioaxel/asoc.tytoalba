import { beforeAll, describe, expect, it } from 'vitest'
import { solveChallenge } from 'altcha-lib'
import { deriveKey } from 'altcha-lib/algorithms/pbkdf2'

// Auto-imports de Nitro que usan los utils
process.env.NUXT_SESSION_PASSWORD = 'x'.repeat(64)
Object.assign(globalThis, {
  createError: (o: { statusCode: number, message: string }) => Object.assign(new Error(o.message), o),
})

let A: typeof import('../../server/utils/antibots')
const codificar = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64')

/** Hace lo mismo que el widget en el navegador: pide reto, lo resuelve y codifica. */
async function resolverComoNavegador() {
  const reto = await A.crearRetoAntibots()
  const solucion = await solveChallenge({ challenge: reto, deriveKey })
  return { reto, payload: codificar({ challenge: { parameters: reto.parameters, signature: reto.signature }, solution: solucion }) }
}
const dentroDe = (s: number) => Date.now() + s * 1000

beforeAll(async () => {
  A = await import('../../server/utils/antibots')
})

describe('verificación anti-bots (ALTCHA)', () => {
  it('acepta una solución correcta enviada tras el tiempo mínimo', async () => {
    const { payload } = await resolverComoNavegador()
    await expect(A.verificarRetoAntibots(payload, dentroDe(A.SEGUNDOS_MINIMOS_FORMULARIO + 1))).resolves.toBeUndefined()
  })

  it('rechaza envíos demasiado rápidos (scripts)', async () => {
    const { reto, payload } = await resolverComoNavegador()
    const emitidoEn = Number(reto.parameters.data!.emitidoEn)
    await expect(A.verificarRetoAntibots(payload, emitidoEn + 1000)).rejects.toMatchObject({ message: expect.stringContaining('demasiado rápido') })
  })

  it('rechaza reutilizar la misma solución', async () => {
    const { payload } = await resolverComoNavegador()
    await A.verificarRetoAntibots(payload, dentroDe(10))
    await expect(A.verificarRetoAntibots(payload, dentroDe(11))).rejects.toMatchObject({ message: expect.stringContaining('ya se ha usado') })
  })

  it('rechaza falsear la hora de apertura (va firmada)', async () => {
    const { reto } = await resolverComoNavegador()
    const parametros = { ...reto.parameters, data: { emitidoEn: 0 } }
    const solucion = await solveChallenge({ challenge: { ...reto, parameters: parametros }, deriveKey })
    const payload = codificar({ challenge: { parameters: parametros, signature: reto.signature }, solution: solucion })
    await expect(A.verificarRetoAntibots(payload, dentroDe(10))).rejects.toMatchObject({ statusCode: 400 })
  })

  it('rechaza retos caducados', async () => {
    const { payload } = await resolverComoNavegador()
    // verifySolution comprueba la caducidad con el reloj real: se simula moviendo Date.now
    const real = Date.now
    Date.now = () => real() + 31 * 60_000
    try {
      await expect(A.verificarRetoAntibots(payload)).rejects.toMatchObject({ statusCode: 400 })
    } finally {
      Date.now = real
    }
  })

  it('rechaza payloads vacíos, basura o el modo de prueba del widget', async () => {
    for (const malo of [undefined, '', 'no-es-base64', codificar({ challenge: null, solution: null, test: true })]) {
      await expect(A.verificarRetoAntibots(malo, dentroDe(10))).rejects.toMatchObject({ statusCode: 400 })
    }
  })

  it('detecta spam por exceso de enlaces', () => {
    expect(A.pareceSpam('Hola, quería información sobre el rocódromo')).toBe(false)
    expect(A.pareceSpam('http://a.com http://b.com http://c.com www.d.com')).toBe(true)
    expect(A.pareceSpam('[url=http://x.com]oferta[/url]')).toBe(true)
  })
})

describe('correo de contacto (Resend)', () => {
  Object.assign(globalThis, { useRuntimeConfig: () => ({ correo: { resendApiKey: 're_prueba', destino: '', remitente: '' } }) })

  it('no permite inyectar cabeceras desde el nombre, el email o el asunto', async () => {
    const { componerCorreoContacto } = await import('../../server/utils/correo')
    const c = componerCorreoContacto({
      nombre: 'Ana\r\nBcc: victima@ejemplo.com',
      email: 'ana@ejemplo.com\r\nBcc: otra@ejemplo.com',
      asunto: 'Otro',
      mensaje: '<script>alert(1)</script> hola',
    })
    expect(c.subject).not.toMatch(/[\r\n]/)
    expect(c.replyTo).not.toMatch(/[\r\n]/)
    expect(c).not.toHaveProperty('html') // solo texto plano
  })

  it('envía a asoc.tytoalba@gmail.com por la API de Resend, con respuesta al visitante', async () => {
    const { enviarCorreoContacto } = await import('../../server/utils/correo')
    const real = globalThis.fetch
    let peticion: { url: string, init: RequestInit } | undefined
    globalThis.fetch = (async (url: string, init: RequestInit) => {
      peticion = { url, init }
      return new Response('{"id":"x"}', { status: 200 })
    }) as typeof fetch
    try {
      await enviarCorreoContacto({ nombre: 'Ana', email: 'ana@ejemplo.com', asunto: 'Otro', mensaje: 'Hola, quería información' })
    } finally {
      globalThis.fetch = real
    }
    expect(peticion!.url).toBe('https://api.resend.com/emails')
    expect((peticion!.init.headers as Record<string, string>).Authorization).toBe('Bearer re_prueba')
    const cuerpo = JSON.parse(String(peticion!.init.body))
    expect(cuerpo.to).toEqual(['asoc.tytoalba@gmail.com'])
    expect(cuerpo.from).toBe('Web Tyto Alba <onboarding@resend.dev>')
    expect(cuerpo.reply_to).toBe('ana@ejemplo.com')
  })

  it('lanza error si Resend rechaza el envío (para guardar la copia como tarea)', async () => {
    const { enviarCorreoContacto } = await import('../../server/utils/correo')
    const real = globalThis.fetch
    globalThis.fetch = (async () => new Response('{"message":"invalid key"}', { status: 401 })) as typeof fetch
    try {
      await expect(enviarCorreoContacto({ nombre: 'Ana', email: 'ana@ejemplo.com', asunto: 'Otro', mensaje: 'Hola, quería información' }))
        .rejects.toThrow('Resend respondió 401')
    } finally {
      globalThis.fetch = real
    }
  })
})
