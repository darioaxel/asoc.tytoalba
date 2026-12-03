// server/utils/correo.ts
// Envío de correo mediante Resend (servicio externo, plan gratuito: 100/día, 3.000/mes).
// La asociación no comparte ninguna contraseña de Gmail: solo una clave de API de Resend.
//
//   NUXT_CORREO_RESEND_API_KEY = re_xxx (resend.com → API Keys, permiso "Sending access")
//   NUXT_CORREO_DESTINO        = (opcional) por defecto asoc.tytoalba@gmail.com
//   NUXT_CORREO_REMITENTE      = (opcional) por defecto "Web Tyto Alba <onboarding@resend.dev>"
//
// Sin dominio verificado, Resend solo entrega a la dirección con la que se creó la cuenta:
// por eso la cuenta de Resend debe registrarse con asoc.tytoalba@gmail.com. Si se verifica
// tytoalba.org en Resend, poner NUXT_CORREO_REMITENTE="Web Tyto Alba <web@tytoalba.org>".

const API_RESEND = 'https://api.resend.com/emails'

function configuracion() {
  const { correo } = useRuntimeConfig()
  return {
    apiKey: String(correo.resendApiKey || ''),
    destino: String(correo.destino || 'asoc.tytoalba@gmail.com'),
    remitente: String(correo.remitente || 'Web Tyto Alba <onboarding@resend.dev>'),
  }
}

export function correoConfigurado(): boolean {
  return !!configuracion().apiKey
}

/** Quita saltos de línea y caracteres de control (evita inyección de cabeceras). */
export function limpiarLinea(texto: string, max = 200): string {
  // eslint-disable-next-line no-control-regex
  return texto.replace(/[\u0000-\u001F\u007F]+/g, ' ').trim().slice(0, max)
}

export interface MensajeContacto {
  nombre: string
  email: string
  telefono?: string
  asunto: string
  mensaje: string
}

/** Construye el correo (solo texto plano: nada del visitante se interpreta como HTML). */
export function componerCorreoContacto(m: MensajeContacto) {
  const nombre = limpiarLinea(m.nombre, 100)
  const email = limpiarLinea(m.email, 254)
  const asunto = limpiarLinea(m.asunto, 100)
  return {
    subject: `[Web] ${asunto} - ${nombre}`,
    // "Responder" en Gmail contesta directamente al visitante
    replyTo: email,
    text: [
      'Mensaje recibido desde el formulario de contacto de www.tytoalba.org',
      '',
      `Nombre:   ${nombre}`,
      `Email:    ${email}`,
      `Teléfono: ${m.telefono ? limpiarLinea(m.telefono, 30) : 'No indicado'}`,
      `Asunto:   ${asunto}`,
      '',
      '--- Mensaje ---',
      m.mensaje.trim(),
      '',
      '---',
      'Pulsa "Responder" para contestar directamente a esta persona.',
    ].join('\n'),
  }
}

export async function enviarCorreoContacto(m: MensajeContacto): Promise<void> {
  const c = configuracion()
  const correo = componerCorreoContacto(m)
  const respuesta = await fetch(API_RESEND, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${c.apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: c.remitente,
      to: [c.destino],
      reply_to: correo.replyTo,
      subject: correo.subject,
      text: correo.text,
    }),
    signal: AbortSignal.timeout(15_000),
  })
  if (!respuesta.ok) {
    // El cuerpo de error de Resend no contiene datos del visitante
    const detalle = await respuesta.text().catch(() => '')
    throw new Error(`Resend respondió ${respuesta.status}: ${detalle.slice(0, 300)}`)
  }
}
