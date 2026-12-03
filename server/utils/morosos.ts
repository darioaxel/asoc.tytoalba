// server/utils/morosos.ts
// Socios con recibos VENCIDOS sin pagar (de cualquier mes, no solo del actual).

export interface ReciboMoroso {
  id: string
  number: string
  concept: string
  dueDate: Date
  totalAmount: number
  paidAmount: number
  debt: number
  status: string
}

export interface Moroso {
  userId: string
  firstName: string | null
  lastName: string | null
  email: string
  phone: string | null
  memberType: { name: string } | null
  receipts: ReciboMoroso[]
  totalDebt: number
  receiptCount: number
}

export async function obtenerMorosos(fechaCorte = new Date()) {
  const recibos = await prisma.receipt.findMany({
    where: {
      status: { in: ESTADOS_SIN_PAGAR },
      isLocked: false,
      deletedAt: null,
      dueDate: { lt: fechaCorte },
    },
    include: {
      user: {
        select: {
          id: true, firstName: true, lastName: true, email: true, phone: true,
          memberType: { select: { name: true } },
        },
      },
    },
    orderBy: { dueDate: 'asc' },
  })

  const porSocio = new Map<string, Moroso>()
  for (const r of recibos) {
    const moroso = porSocio.get(r.userId) ?? {
      userId: r.userId,
      firstName: r.user.firstName,
      lastName: r.user.lastName,
      email: r.user.email,
      phone: r.user.phone,
      memberType: r.user.memberType,
      receipts: [],
      totalDebt: 0,
      receiptCount: 0,
    }
    const deuda = importePendiente(r)
    moroso.receipts.push({
      id: r.id,
      number: r.number,
      concept: r.concept,
      dueDate: r.dueDate,
      totalAmount: Number(r.totalAmount),
      paidAmount: Number(r.paidAmount),
      debt: deuda,
      status: r.status,
    })
    moroso.totalDebt = Math.round((moroso.totalDebt + deuda) * 100) / 100
    moroso.receiptCount++
    porSocio.set(r.userId, moroso)
  }

  const morosos = [...porSocio.values()]
    .filter(m => m.totalDebt > 0)
    .sort((a, b) => b.totalDebt - a.totalDebt)

  return {
    fechaCorte,
    month: fechaCorte.getMonth() + 1,
    year: fechaCorte.getFullYear(),
    monthName: `recibos vencidos a ${fechaCorte.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })}`,
    morosos,
    summary: {
      totalSocios: morosos.length,
      totalRecibos: morosos.reduce((s, m) => s + m.receiptCount, 0),
      totalDebt: Math.round(morosos.reduce((s, m) => s + m.totalDebt, 0) * 100) / 100,
    },
  }
}
