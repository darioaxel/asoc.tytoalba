// ~/server/api/auth/register.post.ts
// Registro público: crea la cuenta INACTIVA y avisa a la junta con una tarea.
// La cuenta se activa desde /socios/lista (toggle-status). No se crea sesión.

import { z } from 'zod'
import bcrypt from 'bcrypt'
import { Prisma, Role, TaskStatus, TaskType } from '../../../prisma/generated/client'

const opcional = (max: number) =>
  z.string().trim().max(max).optional().transform(v => (v ? v : undefined))

const registerSchema = z.object({
  firstName: z.string().trim().min(2, 'Nombre muy corto').max(100),
  lastName: z.string().trim().min(2, 'Apellidos muy cortos').max(100),
  email: z.string().trim().email('Email inválido').toLowerCase(),
  password: z.string().min(8, 'Mínimo 8 caracteres').max(200),
  dni: opcional(20).transform(v => v?.toUpperCase()),
  phone: opcional(30),
  birthDate: opcional(10).refine(v => !v || !Number.isNaN(Date.parse(v)), 'Fecha no válida'),
  address: z.object({
    addressLine: opcional(255),
    floorDoor: opcional(50),
    postalCode: opcional(10),
    locality: opcional(100),
    province: opcional(100),
  }).partial().optional(),
})

export default defineEventHandler(async (event) => {
  await limitarPeticiones(event, 'registro', 5, 60 * 60)

  const body = await readValidatedBody(event, registerSchema.parse)

  const exists = await prisma.user.findUnique({ where: { email: body.email }, select: { id: true } })
  if (exists) {
    throw createError({ statusCode: 409, message: 'Este email ya está registrado' })
  }

  const passwordHash = await bcrypt.hash(body.password, 12)
  const dir = body.address
  const direccionCompleta = !!(dir?.addressLine && dir.postalCode && dir.locality && dir.province)

  const admins = await prisma.user.findMany({
    where: { role: { in: [Role.ADMIN, Role.ROOT] }, isActive: true },
    select: { id: true },
  })

  try {
    const user = await prisma.$transaction(async (tx) => {
      const nuevo = await tx.user.create({
        data: {
          email: body.email,
          firstName: body.firstName,
          lastName: body.lastName,
          dni: body.dni,
          phone: body.phone,
          birthDate: body.birthDate ? new Date(body.birthDate) : undefined,
          role: Role.USER,
          isActive: false, // pendiente de aprobación por la junta
          passwordHash,
          ...(direccionCompleta && {
            address: {
              create: {
                addressLine: dir!.addressLine!,
                floorDoor: dir!.floorDoor,
                postalCode: dir!.postalCode!,
                locality: dir!.locality!,
                province: dir!.province!,
              },
            },
          }),
        },
        select: { id: true, email: true, firstName: true, lastName: true },
      })

      if (admins.length > 0) {
        await tx.task.create({
          data: {
            shortDesc: `Aprobar alta de cuenta - ${nuevo.firstName} ${nuevo.lastName}`,
            longDesc:
              `Se ha registrado una nueva cuenta en la web.\n\n` +
              `- Nombre: ${nuevo.firstName} ${nuevo.lastName}\n` +
              `- Email: ${nuevo.email}\n\n` +
              `La cuenta está INACTIVA. Revisa los datos y actívala desde "Lista de socios" ` +
              `si corresponde a un socio de la asociación.`,
            type: TaskType.IMPORTANTE,
            status: TaskStatus.CREADA,
            creatorId: admins[0]!.id,
            assignees: { create: admins.map(a => ({ userId: a.id })) },
          },
        })
      }

      return nuevo
    })

    return {
      success: true,
      pendienteAprobacion: true,
      message: 'Cuenta creada. La junta revisará tu solicitud y te avisará cuando esté activa.',
      user,
    }
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      const campos = String((error.meta as { target?: unknown } | undefined)?.target ?? '')
      throw createError({
        statusCode: 409,
        message: campos.includes('dni') ? 'Este DNI ya está registrado' : 'Este email ya está registrado',
      })
    }
    throw error
  }
})
