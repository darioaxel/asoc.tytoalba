// server/utils/autorizacion.ts
// Helpers de autenticación y roles para los endpoints.

import type { H3Event } from 'h3'

export type Rol = 'USER' | 'ADMIN' | 'ROOT'

export const ROLES_ADMIN: Rol[] = ['ADMIN', 'ROOT']

export function esAdmin(rol?: string | null): boolean {
  return rol === 'ADMIN' || rol === 'ROOT'
}

/** Exige sesión iniciada. Devuelve el usuario de la sesión. */
export async function requerirUsuario(event: H3Event) {
  const session = await getUserSession(event)
  if (!session.user?.id) {
    throw createError({ statusCode: 401, message: 'No autenticado' })
  }
  return session.user
}

/** Exige sesión con alguno de los roles indicados. */
export async function requerirRol(event: H3Event, roles: Rol[]) {
  const usuario = await requerirUsuario(event)
  if (!roles.includes(usuario.role as Rol)) {
    throw createError({ statusCode: 403, message: 'No tienes permisos para realizar esta acción' })
  }
  return usuario
}

/** Exige sesión de ADMIN o ROOT. */
export function requerirAdmin(event: H3Event) {
  return requerirRol(event, ROLES_ADMIN)
}

/** Filtro Prisma para File: un socio solo puede reutilizar archivos que ha subido él. */
export function filtroArchivosPropios(usuario: { id: string, role?: string | null }) {
  return esAdmin(usuario.role) ? {} : { ownerId: usuario.id }
}
