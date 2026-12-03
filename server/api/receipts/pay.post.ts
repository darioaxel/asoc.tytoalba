// server/api/receipts/pay.post.ts
// El socio envía un justificante de transferencia para uno o varios recibos.

import { z } from 'zod'

const pagoSchema = z.object({
  receiptIds: z.array(z.string().uuid()).min(1, 'Selecciona al menos un recibo').max(60),
  fileId: z.string().uuid('Adjunta el justificante de pago'),
})

export default defineEventHandler(async (event) => {
  const usuario = await requerirUsuario(event)
  const body = await readValidatedBody(event, pagoSchema.parse)
  const receiptIds = [...new Set(body.receiptIds)]

  const resultado = await registrarPagoTransferencia(usuario.id, receiptIds, body.fileId)

  return {
    success: true,
    receiptsPaid: resultado.recibos,
    total: resultado.total,
    message: 'Pago registrado. La junta lo validará cuando compruebe la transferencia.',
  }
})
