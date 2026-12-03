import { describe, expect, it } from 'vitest'
import { dniValido, esquemaCambioPassword, esquemaPerfil } from '../../shared/utils/esquemas'

describe('dniValido', () => {
  it('acepta DNI y NIE con letra correcta', () => {
    expect(dniValido('12345678Z')).toBe(true)
    expect(dniValido('12345678-z')).toBe(true)
    expect(dniValido('X1234567L')).toBe(true)
  })
  it('rechaza letra incorrecta o formato inválido', () => {
    expect(dniValido('12345678A')).toBe(false)
    expect(dniValido('1234Z')).toBe(false)
    expect(dniValido('')).toBe(false)
  })
})

describe('esquemaPerfil', () => {
  const base = { firstName: 'Ana', lastName: 'García' }

  it('normaliza vacíos a undefined y el DNI a mayúsculas sin guiones', () => {
    const r = esquemaPerfil.parse({ ...base, phone: '', dni: '12345678-z' })
    expect(r.phone).toBeUndefined()
    expect(r.dni).toBe('12345678Z')
  })
  it('rechaza código postal, teléfono y fecha futura inválidos', () => {
    const r = esquemaPerfil.safeParse({ ...base, postalCode: '123', phone: 'abc', birthDate: '2999-01-01' })
    expect(r.success).toBe(false)
    const campos = r.error!.issues.map(i => i.path[0])
    expect(campos).toEqual(expect.arrayContaining(['postalCode', 'phone', 'birthDate']))
  })
  it('exige nombre y apellidos', () => {
    expect(esquemaPerfil.safeParse({ firstName: '', lastName: '' }).success).toBe(false)
  })
})

describe('esquemaCambioPassword', () => {
  it('exige que coincidan las contraseñas', () => {
    const r = esquemaCambioPassword.safeParse({ currentPassword: 'x', newPassword: '12345678', confirmPassword: '87654321' })
    expect(r.success).toBe(false)
    expect(r.error!.issues[0]!.path).toEqual(['confirmPassword'])
  })
})
