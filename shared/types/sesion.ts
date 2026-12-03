// shared/types/sesion.ts
// Tipos de sesión compartidos entre cliente y servidor.

export type RolUsuario = 'USER' | 'ADMIN' | 'ROOT'

/** Respuesta de GET /api/user */
export interface FullUser {
  id: string
  email: string
  emailPersonal: string | null
  name: string | null
  lastName: string | null
  phone: string | null
  dni: string | null
  birthDate: string | null
  picture: string | null
  role: RolUsuario
  createdAt: string
  updatedAt: string
  loggedInAt?: string
}

export interface UserSessionState {
  user: FullUser | null
  loggedIn: boolean
  loading: boolean
  role: RolUsuario | null
}
