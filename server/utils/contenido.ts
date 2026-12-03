// server/utils/contenido.ts
// Conversión y saneado del contenido de los posts.
// El contenido puede venir en markdown (posts antiguos / seed) o en HTML
// (editor Novel/Tiptap). Siempre se devuelve HTML saneado para usar con v-html.

import { marked } from 'marked'
import sanitizeHtml from 'sanitize-html'

const opcionesSaneado: sanitizeHtml.IOptions = {
  allowedTags: [
    'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'br', 'hr', 'span', 'div',
    'strong', 'b', 'em', 'i', 'u', 's', 'del', 'mark', 'sub', 'sup',
    'ul', 'ol', 'li', 'blockquote', 'pre', 'code',
    'a', 'img', 'figure', 'figcaption',
    'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td',
  ],
  allowedAttributes: {
    'a': ['href', 'title', 'target', 'rel'],
    'img': ['src', 'alt', 'title', 'width', 'height', 'loading'],
    'th': ['colspan', 'rowspan'],
    'td': ['colspan', 'rowspan'],
    'code': ['class'],
    '*': [],
  },
  // Sin javascript:, data:, vbscript:...
  allowedSchemes: ['http', 'https', 'mailto', 'tel'],
  allowedSchemesByTag: { img: ['http', 'https'] },
  allowProtocolRelative: false,
  transformTags: {
    a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer nofollow' }),
    img: sanitizeHtml.simpleTransform('img', { loading: 'lazy' }),
  },
}

/** Sanea HTML arbitrario dejando solo etiquetas y atributos seguros. */
export function sanearHtml(html: string): string {
  return sanitizeHtml(html, opcionesSaneado)
}

/** Heurística: el editor siempre produce contenido que empieza por una etiqueta. */
function pareceHtml(contenido: string): boolean {
  return /^\s*<[a-z!]/i.test(contenido)
}

/**
 * Saneado al guardar: el HTML del editor se limpia; el markdown se guarda tal cual
 * (se sanea al convertirlo a HTML en la lectura).
 */
export function sanearContenidoAlGuardar(contenido: string | null | undefined): string {
  if (!contenido) return ''
  return pareceHtml(contenido) ? sanearHtml(contenido) : contenido
}

/** Convierte el contenido de un post (markdown o HTML) a HTML seguro. */
export function contenidoAHtmlSeguro(contenido: string | null | undefined): string {
  if (!contenido) return ''
  const html = pareceHtml(contenido)
    ? contenido
    : (marked.parse(contenido, { async: false, gfm: true, breaks: true }) as string)
  return sanearHtml(html)
}
