// server/api/contact.post.ts
// Formulario de contacto público → correo a asoc.tytoalba@gmail.com vía Resend
// (y copia como tarea para la junta, para que no se pierda si falla el correo).
//
// Filtros contra envíos automáticos, en este orden:
//   1. Límite por IP (5/hora) y global (80/día: por debajo de los 100/día gratuitos de Resend).
//   2. Honeypot: campo oculto que solo rellenan los bots → se finge éxito.
//   3. ALTCHA: prueba de trabajo firmada, de un solo uso y con tiempo mínimo.
//   4. Heurística de spam (exceso de enlaces).

import { z } from 'zod'
import { TaskType, TaskStatus, Role } from '../../prisma/generated/client'

const esquemaPeticion = esquemaContacto.extend({
  web: z.string().max(500).optional(), // honeypot
  altcha: z.string().max(10_000).optional(),
})

export default defineEventHandler(async (event) => {
  await limitarPeticiones(event, 'contacto', 5, 60 * 60)

  const cuerpo = await readBody(event)
  const resultado = esquemaPeticion.safeParse(cuerpo)
  if (!resultado.success) {
    throw createError({ statusCode: 400, message: resultado.error.issues[0]?.message || 'Datos inválidos' })
  }
  const datos = resultado.data

  // Honeypot relleno: es un bot. Se responde como si todo fuera bien para no darle pistas.
  if (datos.web) {
    return { success: true, message: 'Mensaje enviado correctamente' }
  }

  await verificarRetoAntibots(datos.altcha)

  if (pareceSpam(datos.message)) {
    throw createError({ statusCode: 400, message: 'El mensaje contiene demasiados enlaces' })
  }

  await limitarPeticiones(event, 'contacto-global', 80, 24 * 60 * 60, 'todos')

  const asunto = ASUNTOS_CONTACTO[datos.subject]
  const mensaje = { nombre: datos.name, email: datos.email, telefono: datos.phone, asunto, mensaje: datos.message }

  // 1. Correo a la asociación
  let correoEnviado = false
  if (correoConfigurado()) {
    try {
      await enviarCorreoContacto(mensaje)
      correoEnviado = true
    } catch (error) {
      // Sin datos personales en el log
      console.error('Contacto: no se pudo enviar el correo:', (error as Error).message)
    }
  } else {
    console.error('Contacto: falta configurar NUXT_CORREO_RESEND_API_KEY')
  }

  // 2. Copia como tarea para la junta
  const admins = await prisma.user.findMany({
    where: { role: { in: [Role.ADMIN, Role.ROOT] }, isActive: true },
    select: { id: true },
  })
  if (admins.length > 0) {
    const { text } = componerCorreoContacto(mensaje)
    await prisma.task.create({
      data: {
        shortDesc: limpiarLinea(`Contacto web: ${asunto} - ${datos.name}`, 200),
        longDesc: `${text}\n\n${correoEnviado ? 'También se ha enviado por correo.' : '⚠️ El correo NO se pudo enviar: responder desde aquí.'}`,
        type: TaskType.IMPORTANTE,
        status: TaskStatus.CREADA,
        creatorId: admins[0]!.id,
        assignees: { create: admins.map(a => ({ userId: a.id, assignedAt: new Date() })) },
      },
    })
  } else if (!correoEnviado) {
    throw createError({ statusCode: 503, message: 'No se ha podido enviar el mensaje. Escríbenos por email.' })
  }

  return { success: true, message: 'Mensaje enviado correctamente' }
})
