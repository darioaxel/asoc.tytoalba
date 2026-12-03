// server/api/admin/receipts/stats.get.ts
// Estadísticas de recibos de un año para tesorería.

import { ReceiptStatus } from '../../../../prisma/generated/client'

export default defineEventHandler(async (event) => {
  await requerirAdmin(event)

  const { year } = getQuery(event)
  const fiscalYear = Number.parseInt(String(year ?? new Date().getFullYear())) || new Date().getFullYear()

  const porEstado = await prisma.receipt.groupBy({
    by: ['status'],
    where: { fiscalYear, deletedAt: null },
    _count: { id: true },
    _sum: { totalAmount: true },
  })
  const [bloqueados, sociosConRecibos] = await Promise.all([
    prisma.receipt.count({ where: { fiscalYear, deletedAt: null, isLocked: true } }),
    prisma.receipt.groupBy({ by: ['userId'], where: { fiscalYear, deletedAt: null } }),
  ])

  const estado = (s: ReceiptStatus) => {
    const fila = porEstado.find(f => f.status === s)
    return { count: fila?._count.id ?? 0, amount: Number(fila?._sum.totalAmount ?? 0) }
  }

  const pending = estado(ReceiptStatus.PENDING)
  const underReview = estado(ReceiptStatus.IN_PROCESS)
  const partial = estado(ReceiptStatus.PARTIALLY_PAID)
  const paid = estado(ReceiptStatus.FULLY_PAID)
  const returned = estado(ReceiptStatus.RETURNED)

  const totalAmount = pending.amount + underReview.amount + partial.amount + paid.amount + returned.amount
  const cobrable = totalAmount

  return {
    fiscalYear,
    summary: {
      totalReceipts: pending.count + underReview.count + partial.count + paid.count + returned.count,
      totalAmount,
      activeUsers: sociosConRecibos.length,
      locked: bloqueados,
    },
    byStatus: { pending, underReview, partial, paid, returned },
    collectionRate: cobrable > 0 ? Number(((paid.amount / cobrable) * 100).toFixed(2)) : 0,
  }
})
