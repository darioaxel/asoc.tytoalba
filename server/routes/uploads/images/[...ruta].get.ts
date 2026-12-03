// server/routes/uploads/images/[...ruta].get.ts
// Imágenes del blog: públicas, servidas desde el volumen persistente.

export default defineEventHandler(async (event) => {
  const ruta = resolverRutaSegura('images', getRouterParam(event, 'ruta') || '')
  if (!ruta) {
    throw createError({ statusCode: 404, message: 'Archivo no encontrado' })
  }
  // Los nombres son únicos (timestamp + aleatorio): se pueden cachear mucho tiempo
  return enviarArchivo(event, ruta, { cache: 'public, max-age=31536000, immutable' })
})
