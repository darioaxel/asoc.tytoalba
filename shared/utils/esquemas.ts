// shared/utils/esquemas.ts
// Esquemas Zod compartidos entre cliente (formularios) y servidor (endpoints).
// Un único sitio para las reglas de validación.

import { z } from 'zod'

const textoOpcional = (max: number) =>
  z.string().trim().max(max).optional().or(z.literal('')).transform(v => v || undefined)

/** DNI/NIE español con letra de control. */
export function dniValido(valor: string): boolean {
  const v = valor.toUpperCase().replace(/[\s-]/g, '')
  const m = /^([XYZ]?)(\d{7,8})([A-Z])$/.exec(v)
  if (!m) return false
  const prefijo = { X: '0', Y: '1', Z: '2' }[m[1] as 'X' | 'Y' | 'Z'] ?? ''
  const numero = Number(prefijo + m[2])
  return 'TRWAGMYFPDXBNJZSQVHLCKE'[numero % 23] === m[3]
}

export const esquemaPerfil = z.object({
  firstName: z.string().trim().min(2, 'El nombre es obligatorio').max(100),
  lastName: z.string().trim().min(2, 'Los apellidos son obligatorios').max(100),
  phone: textoOpcional(30)
    .refine(v => !v || /^[+\d][\d\s-]{6,}$/.test(v), 'Teléfono no válido'),
  dni: textoOpcional(20)
    .transform(v => v?.toUpperCase().replace(/[\s-]/g, ''))
    .refine(v => !v || dniValido(v), 'DNI/NIE no válido'),
  birthDate: textoOpcional(10)
    .refine(v => !v || !Number.isNaN(Date.parse(v)), 'Fecha no válida')
    .refine(v => !v || new Date(v) < new Date(), 'La fecha no puede ser futura'),
  addressLine: textoOpcional(255),
  floorDoor: textoOpcional(50),
  postalCode: textoOpcional(10)
    .refine(v => !v || /^\d{5}$/.test(v), 'Código postal de 5 dígitos'),
  locality: textoOpcional(100),
  province: textoOpcional(100),
})

export type DatosPerfil = z.infer<typeof esquemaPerfil>

export const esquemaCambioPassword = z.object({
  currentPassword: z.string().min(1, 'La contraseña actual es obligatoria'),
  newPassword: z.string().min(8, 'Mínimo 8 caracteres').max(200),
  confirmPassword: z.string().min(1, 'Confirma la nueva contraseña'),
}).refine(d => d.newPassword === d.confirmPassword, {
  message: 'Las contraseñas no coinciden',
  path: ['confirmPassword'],
})

export const ASUNTOS_CONTACTO = {
  informacion: 'Información general',
  socio: 'Hacerme socio',
  instalaciones: 'Reserva de instalaciones',
  actividades: 'Actividades y eventos',
  otro: 'Otro',
} as const

export const esquemaContacto = z.object({
  name: z.string().trim().min(2, 'El nombre debe tener al menos 2 caracteres').max(100),
  email: z.string().trim().email('Introduce un email válido').max(254),
  phone: textoOpcional(30),
  subject: z.enum(Object.keys(ASUNTOS_CONTACTO) as [keyof typeof ASUNTOS_CONTACTO], {
    errorMap: () => ({ message: 'Selecciona un asunto' }),
  }),
  message: z.string().trim().min(10, 'El mensaje debe tener al menos 10 caracteres').max(5000, 'Máximo 5000 caracteres'),
})

export type DatosContacto = z.infer<typeof esquemaContacto>
