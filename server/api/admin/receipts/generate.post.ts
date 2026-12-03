// server/api/admin/receipts/generate.post.ts
// Genera los recibos de cuota de un mes (idempotente: no duplica).

import { z } from 'zod'

const generarSchema = z.object({
  year: z.number().int().min(2020).max(2100),
  month: z.number().int().min(1).max(12),
  unlock: z.boolean().default(false), // publicarlos ya (visibles para los socios)
})

export default defineEventHandler(async (event) => {
  await requerirAdmin(event)
  const body = await readValidatedBody(event, generarSchema.parse)

  const resultado = await generarRecibosMensuales(body.year, body.month, { desbloquear: body.unlock })

  return {
    success: true,
    ...resultado,
    message: resultado.generados === 0
      ? 'No había recibos que generar: todos los socios ya tienen la cuota de ese mes.'
      : `${resultado.generados} recibo(s) generado(s)${body.unlock ? ' y publicados' : ' (bloqueados hasta que los publiques)'}.`,
  }
})
