// server/api/admin/receipts/validate.post.ts
// La junta valida un pago en trámite → FULLY_PAID + asiento contable.

import { z } from 'zod'

const validateSchema = z.object({
  receiptId: z.string().uuid('ID de recibo inválido'),
  notes: z.string().trim().max(500, 'Notas demasiado largas').optional(),
})

export default defineEventHandler(async (event) => {
  const admin = await requerirAdmin(event)
  const body = await readValidatedBody(event, validateSchema.parse)

  const receipt = await validarPago(body.receiptId, admin, body.notes || undefined)

  return { success: true, message: `Pago del recibo ${receipt.number} validado`, receipt }
})
