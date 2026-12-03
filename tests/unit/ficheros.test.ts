import { describe, expect, it } from 'vitest'
import { detectarMime, resolverRutaSegura, DIRECTORIO_UPLOADS } from '../../server/utils/ficheros'

describe('detectarMime (magic bytes)', () => {
  it('reconoce los formatos permitidos', () => {
    expect(detectarMime(Buffer.from([0xFF, 0xD8, 0xFF, 0xE0, 0, 0, 0, 0, 0, 0, 0, 0]))).toBe('image/jpeg')
    expect(detectarMime(Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0]))).toBe('image/png')
    expect(detectarMime(Buffer.from('%PDF-1.7\n%âãÏÓ'))).toBe('application/pdf')
    expect(detectarMime(Buffer.from('RIFF\0\0\0\0WEBPVP8 '))).toBe('image/webp')
  })
  it('rechaza HTML/SVG disfrazados', () => {
    expect(detectarMime(Buffer.from('<svg onload=alert(1)>'))).toBeNull()
    expect(detectarMime(Buffer.from('<!DOCTYPE html><html>'))).toBeNull()
  })
})

describe('resolverRutaSegura (path traversal)', () => {
  it('resuelve rutas dentro de la carpeta', () => {
    expect(resolverRutaSegura('images', 'foto.png')?.startsWith(DIRECTORIO_UPLOADS)).toBe(true)
  })
  it('bloquea salir de la carpeta', () => {
    expect(resolverRutaSegura('images', '../receipts/recibo.pdf')).toBeNull()
    expect(resolverRutaSegura('images', '../../etc/passwd')).toBeNull()
    expect(resolverRutaSegura('receipts', '/etc/passwd')).toBeNull()
  })
})
