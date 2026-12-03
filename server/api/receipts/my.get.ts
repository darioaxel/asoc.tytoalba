// server/api/receipts/my.get.ts
// Recibos del socio para un año, con la deuda total calculada igual que en el resto de la app.

export default defineEventHandler(async (event) => {
  const usuario = await requerirUsuario(event)

  const { year } = getQuery(event)
  const anioActual = new Date().getFullYear()
  const fiscalYear = Number.parseInt(String(year ?? anioActual)) || anioActual

  const [recibos, anios, resumen] = await Promise.all([
    prisma.receipt.findMany({
      where: { userId: usuario.id, fiscalYear, deletedAt: null, isLocked: false },
      orderBy: { issueDate: 'asc' },
      include: {
        receiptFiles: { include: { file: { select: { id: true, name: true, path: true, mime: true } } } },
        payments: { select: { id: true, amount: true, method: true, paymentDate: true } },
      },
    }),
    prisma.receipt.findMany({
      where: { userId: usuario.id, deletedAt: null, isLocked: false },
      distinct: ['fiscalYear'],
      select: { fiscalYear: true },
      orderBy: { fiscalYear: 'desc' },
    }),
    resumenDeuda(usuario.id),
  ])

  const receipts = recibos.map(r => ({
    ...r,
    baseAmount: Number(r.baseAmount),
    returnCharge: Number(r.returnCharge),
    totalAmount: Number(r.totalAmount),
    paidAmount: Number(r.paidAmount),
    payments: r.payments.map(p => ({ ...p, amount: Number(p.amount) })),
  }))

  const availableYears = [...new Set([anioActual, ...anios.map(a => a.fiscalYear)])].sort((a, b) => b - a)

  return {
    receipts,
    debt: resumen.deuda,
    inProcess: resumen.enTramite,
    year: fiscalYear,
    availableYears,
  }
})
