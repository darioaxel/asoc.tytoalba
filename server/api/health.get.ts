// Health check para Docker/Caddy.
// Solo depende de la base de datos: heapUsed/heapTotal cerca del 100 % es normal en V8
// y antes marcaba el contenedor como unhealthy sin motivo.
// No expone versión, entorno ni memoria (endpoint público).

export default defineEventHandler(async (event) => {
  setResponseHeaders(event, { 'Cache-Control': 'no-store' })

  try {
    await prisma.$queryRaw`SELECT 1`
    return { status: 'ok' }
  } catch (error) {
    console.error('Health check: sin conexión a la base de datos', error)
    setResponseStatus(event, 503)
    return { status: 'error' }
  }
})
