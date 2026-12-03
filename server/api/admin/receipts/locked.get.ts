// server/api/admin/receipts/locked.get.ts
// Recibos generados pero aún no publicados (bloqueados), para desbloquearlos.

export default defineEventHandler(async (event) => {
  await requerirAdmin(event)

  const recibos = await prisma.receipt.findMany({
    where: { isLocked: true, deletedAt: null },
    orderBy: [{ issueDate: 'desc' }, { number: 'asc' }],
    take: 500,
    include: { user: { select: { firstName: true, lastName: true, email: true } } },
  })

  return recibos.map(r => ({
    id: r.id,
    number: r.number,
    concept: r.concept,
    issueDate: r.issueDate,
    dueDate: r.dueDate,
    status: r.status,
    totalAmount: Number(r.totalAmount),
    socio: [r.user.firstName, r.user.lastName].filter(Boolean).join(' ') || r.user.email,
  }))
})
