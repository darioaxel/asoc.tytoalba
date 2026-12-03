// server/api/user/profile.put.ts
// El socio actualiza sus datos personales y su dirección.
// El email no se cambia aquí: es el identificador de acceso.

import { Prisma } from '../../../prisma/generated/client'

export default defineEventHandler(async (event) => {
  const usuario = await requerirUsuario(event)
  const datos = await readValidatedBody(event, esquemaPerfil.parse)

  const direccionCompleta = !!(datos.addressLine && datos.postalCode && datos.locality && datos.province)
  const direccionVacia = !datos.addressLine && !datos.postalCode && !datos.locality && !datos.province && !datos.floorDoor
  if (!direccionCompleta && !direccionVacia) {
    throw createError({
      statusCode: 400,
      message: 'Para guardar la dirección rellena dirección, código postal, localidad y provincia',
    })
  }

  try {
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: usuario.id },
        data: {
          firstName: datos.firstName,
          lastName: datos.lastName,
          phone: datos.phone ?? null,
          dni: datos.dni ?? null,
          birthDate: datos.birthDate ? new Date(datos.birthDate) : null,
        },
      })

      if (direccionCompleta) {
        const direccion = {
          addressLine: datos.addressLine!,
          floorDoor: datos.floorDoor ?? null,
          postalCode: datos.postalCode!,
          locality: datos.locality!,
          province: datos.province!,
        }
        await tx.address.upsert({
          where: { userId: usuario.id },
          update: direccion,
          create: { ...direccion, userId: usuario.id },
        })
      }
    })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw createError({ statusCode: 409, message: 'Ese DNI ya está registrado por otro socio' })
    }
    throw error
  }

  // Mantener la sesión al día con el nombre nuevo
  const sesion = await getUserSession(event)
  if (sesion.user) {
    await replaceUserSession(event, {
      ...sesion,
      user: { ...sesion.user, firstName: datos.firstName, lastName: datos.lastName },
    })
  }

  return { success: true, message: 'Perfil actualizado' }
})
