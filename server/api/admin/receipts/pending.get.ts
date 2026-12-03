// server/api/admin/receipts/pending.get.ts
// Cola de validación de la junta: recibos en trámite (justificante enviado).

export default defineEventHandler(async (event) => {
  await requerirAdmin(event)

  const query = getQuery(event)
  const pagina = Math.max(1, Number.parseInt(String(query.page ?? 1)) || 1)
  const limite = Math.min(100, Math.max(1, Number.parseInt(String(query.limit ?? 50)) || 50))
  const busqueda = String(query.search ?? '').trim()

  const where = {
    status: ESTADO_EN_TRAMITE,
    deletedAt: null,
    ...(busqueda && {
      OR: [
        { number: { contains: busqueda, mode: 'insensitive' as const } },
        {
          user: {
            OR: [
              { firstName: { contains: busqueda, mode: 'insensitive' as const } },
              { lastName: { contains: busqueda, mode: 'insensitive' as const } },
              { email: { contains: busqueda, mode: 'insensitive' as const } },
            ],
          },
        },
      ],
    }),
  }

  const [recibos, total, totales] = await Promise.all([
    prisma.receipt.findMany({
      where,
      orderBy: { dueDate: 'asc' },
      skip: (pagina - 1) * limite,
      take: limite,
      include: {
        user: { select: { id: true, firstName: true, lastName: true, email: true, phone: true } },
        payments: {
          orderBy: { paymentDate: 'desc' },
          take: 1,
          include: {
            receiptFile: { include: { file: { select: { id: true, name: true, path: true, mime: true, size: true } } } },
          },
        },
      },
    }),
    prisma.receipt.count({ where }),
    prisma.receipt.aggregate({
      where: { status: ESTADO_EN_TRAMITE, deletedAt: null },
      _count: { id: true },
      _sum: { totalAmount: true },
    }),
  ])

  const receipts = recibos.map(r => ({
    id: r.id,
    number: r.number,
    concept: r.concept,
    fiscalYear: r.fiscalYear,
    dueDate: r.dueDate,
    totalAmount: importePendiente(r),
    user: r.user,
    paymentDate: r.payments[0]?.paymentDate ?? null,
    justificante: r.payments[0]?.receiptFile?.file ?? null,
  }))

  return {
    receipts,
    pagination: { page: pagina, limit: limite, total, pages: Math.ceil(total / limite) },
    stats: { count: totales._count.id, totalAmount: Number(totales._sum.totalAmount ?? 0) },
  }
})
