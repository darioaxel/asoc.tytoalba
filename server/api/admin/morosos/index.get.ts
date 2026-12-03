// server/api/admin/morosos/index.get.ts
// Socios con recibos vencidos sin pagar.

export default defineEventHandler(async (event) => {
  await requerirAdmin(event)
  return { success: true, data: await obtenerMorosos() }
})
