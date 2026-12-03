// Reto ALTCHA para el formulario de contacto (lo pide el widget al cargar).
export default defineEventHandler(async (event) => {
  await limitarPeticiones(event, 'contacto-reto', 30, 15 * 60)
  setResponseHeaders(event, { 'Cache-Control': 'no-store' })
  return crearRetoAntibots()
})
