// server/api/admin/receipts/reject.post.ts
// La junta rechaza un pago en trámite → RETURNED con motivo.
// El socio ve el motivo y puede volver a enviar el justificante.

import { z } from 'zod'

const rejectSchema = z.object({
  receiptId: z.string().uuid('ID de recibo inválido'),
  reason: z.string().trim().min(5, 'El motivo debe tener al menos 5 caracteres').max(500, 'Motivo demasiado largo'),
})

export default defineEventHandler(async (event) => {
  const admin = await requerirAdmin(event)
  const body = await readValidatedBody(event, rejectSchema.parse)

  const receipt = await rechazarPago(body.receiptId, admin, body.reason)

  return {
    success: true,
    message: `Pago del recibo ${receipt.number} rechazado. El socio podrá volver a enviarlo.`,
    receipt,
  }
})
