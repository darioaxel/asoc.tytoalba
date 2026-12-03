// ~/server/api/auth/login.post.ts
import { z } from 'zod'
import bcrypt from 'bcrypt'

const loginSchema = z.object({
  email: z.string().email().toLowerCase(),
  password: z.string().min(8).max(200),
})

const credencialesInvalidas = () =>
  createError({ statusCode: 401, message: 'Credenciales inválidas' })

// Hash ficticio para igualar tiempos cuando el email no existe
let hashFicticio: string | null = null
const obtenerHashFicticio = async () => (hashFicticio ??= await bcrypt.hash('usuario-inexistente', 12))

export default defineEventHandler(async (event) => {
  // Límite por IP (fuerza bruta general)
  await limitarPeticiones(event, 'login-ip', 20, 15 * 60)

  const body = await readValidatedBody(event, loginSchema.parse)

  // Límite por cuenta (fuerza bruta contra un usuario desde varias IPs)
  await limitarPeticiones(event, 'login-email', 10, 15 * 60, body.email)

  const dbUser = await prisma.user.findUnique({
    where: { email: body.email },
    select: {
      id: true,
      email: true,
      role: true,
      firstName: true,
      lastName: true,
      picture: true,
      isActive: true,
      passwordHash: true,
    },
  })

  if (!dbUser || !dbUser.passwordHash) {
    // No revelar por tiempo de respuesta si el email existe
    await bcrypt.compare(body.password, await obtenerHashFicticio())
    throw credencialesInvalidas()
  }

  const valid = await bcrypt.compare(body.password, dbUser.passwordHash)

  if (!valid) {
    await prisma.user.update({
      where: { id: dbUser.id },
      data: { failedLoginAttempts: { increment: 1 } },
    })
    throw credencialesInvalidas()
  }

  if (!dbUser.isActive) {
    // Contraseña correcta, pero la cuenta está pendiente de aprobación o dada de baja
    throw createError({
      statusCode: 403,
      message: 'Tu cuenta no está activa. Si acabas de registrarte, la junta debe aprobar tu alta.',
    })
  }

  await prisma.user.update({
    where: { id: dbUser.id },
    data: { failedLoginAttempts: 0, lastLoginAt: new Date() },
  })

  await setUserSession(event, {
    user: {
      id: dbUser.id,
      email: dbUser.email,
      role: dbUser.role,
      firstName: dbUser.firstName,
      lastName: dbUser.lastName,
      picture: dbUser.picture,
      isActive: dbUser.isActive,
    },
    loggedInAt: new Date().toISOString(),
  })

  return {
    success: true,
    user: {
      id: dbUser.id,
      email: dbUser.email,
      role: dbUser.role,
      firstName: dbUser.firstName,
      lastName: dbUser.lastName,
    },
  }
})
