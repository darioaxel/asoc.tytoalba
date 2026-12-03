// server/api/receipts/pending.get.ts
// Recibos que el socio puede pagar ahora: pendientes y devueltos (reintento).

export default defineEventHandler(async (event) => {
  const usuario = await requerirUsuario(event)

  const recibos = await prisma.receipt.findMany({
    where: {
      userId: usuario.id,
      status: { in: ESTADOS_PAGABLES },
      isLocked: false,
      deletedAt: null,
    },
    orderBy: { dueDate: 'asc' },
    select: {
      id: true,
      number: true,
      fiscalYear: true,
      concept: true,
      status: true,
      totalAmount: true,
      paidAmount: true,
      dueDate: true,
      issueDate: true,
      rejectionReason: true,
    },
  })

  const receipts = recibos.map(({ paidAmount, totalAmount, ...r }) => ({
    ...r,
    // Importe a pagar como número (Decimal llega al cliente como string)
    totalAmount: importePendiente({ totalAmount, paidAmount }),
  }))

  return {
    receipts,
    totalDebt: Math.round(receipts.reduce((s, r) => s + r.totalAmount, 0) * 100) / 100,
    count: receipts.length,
  }
})
