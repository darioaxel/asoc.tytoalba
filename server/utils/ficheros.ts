// server/utils/ficheros.ts
// Almacenamiento y servido de archivos subidos (volumen /app/uploads en Docker).
//
//   uploads/images/    → imágenes del blog: públicas
//   uploads/receipts/  → justificantes y documentos: privados (propietario o junta)

import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { join, resolve, sep, extname } from 'node:path'
import type { H3Event } from 'h3'

export const DIRECTORIO_UPLOADS = resolve(process.env.UPLOADS_DIR || join(process.cwd(), 'uploads'))

export type CarpetaUpload = 'images' | 'receipts'

/** Tipos permitidos y su extensión canónica (nunca se usa la extensión del cliente). */
export const EXTENSION_POR_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'application/pdf': 'pdf',
}

const MIME_POR_EXTENSION: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  pdf: 'application/pdf',
}

/** Detecta el tipo real por la firma del archivo (magic bytes). */
export function detectarMime(datos: Buffer): string | null {
  const empieza = (...bytes: number[]) => bytes.every((b, i) => datos[i] === b)
  if (empieza(0xFF, 0xD8, 0xFF)) return 'image/jpeg'
  if (empieza(0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A)) return 'image/png'
  if (datos.subarray(0, 4).toString('ascii') === 'GIF8') return 'image/gif'
  if (datos.subarray(0, 4).toString('ascii') === 'RIFF' && datos.subarray(8, 12).toString('ascii') === 'WEBP') return 'image/webp'
  if (datos.subarray(0, 5).toString('ascii') === '%PDF-') return 'application/pdf'
  return null
}

/**
 * Resuelve una ruta relativa dentro de una carpeta de uploads impidiendo salir
 * de ella (../, rutas absolutas, etc.). Devuelve null si no es válida.
 */
export function resolverRutaSegura(carpeta: CarpetaUpload, rutaRelativa: string): string | null {
  if (!rutaRelativa || rutaRelativa.includes('\0')) return null
  const base = join(DIRECTORIO_UPLOADS, carpeta)
  const completa = resolve(base, rutaRelativa)
  return completa.startsWith(base + sep) ? completa : null
}

/** Envía un archivo del disco con el Content-Type según su extensión. */
export async function enviarArchivo(
  event: H3Event,
  rutaCompleta: string,
  opciones: { cache: string, descarga?: string },
) {
  const info = await stat(rutaCompleta).catch(() => null)
  if (!info?.isFile()) {
    throw createError({ statusCode: 404, message: 'Archivo no encontrado' })
  }

  const extension = extname(rutaCompleta).slice(1).toLowerCase()
  setResponseHeaders(event, {
    'Content-Type': MIME_POR_EXTENSION[extension] || 'application/octet-stream',
    'Content-Length': String(info.size),
    'Cache-Control': opciones.cache,
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
    ...(opciones.descarga && {
      'Content-Disposition': `inline; filename="${opciones.descarga.replace(/["\\\r\n]/g, '_')}"`,
    }),
  })
  return sendStream(event, createReadStream(rutaCompleta))
}
