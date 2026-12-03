import { describe, expect, it } from 'vitest'
import { contenidoAHtmlSeguro, sanearContenidoAlGuardar, sanearHtml } from '../../server/utils/contenido'

describe('saneado de contenido (XSS)', () => {
  it('elimina scripts, manejadores de eventos y javascript:', () => {
    const html = sanearHtml('<p onclick="x()">hola</p><script>alert(1)</script><a href="javascript:alert(1)">a</a><img src=x onerror=alert(1)>')
    expect(html).not.toMatch(/script|onclick|onerror|javascript:/i)
    expect(html).toContain('<p>hola</p>')
  })
  it('añade rel seguro a los enlaces', () => {
    expect(sanearHtml('<a href="https://ejemplo.org">x</a>')).toMatch(/rel="noopener noreferrer nofollow"/)
  })
  it('convierte markdown a HTML saneado', () => {
    const html = contenidoAHtmlSeguro('# Título\n\n**negrita** <script>alert(1)</script>')
    expect(html).toContain('<h1')
    expect(html).toContain('<strong>negrita</strong>')
    expect(html).not.toContain('<script')
  })
  it('al guardar conserva el markdown tal cual y sanea el HTML', () => {
    expect(sanearContenidoAlGuardar('# Hola\n\ntexto')).toBe('# Hola\n\ntexto')
    expect(sanearContenidoAlGuardar('<p>hola</p><script>x</script>')).not.toContain('<script')
  })
})
