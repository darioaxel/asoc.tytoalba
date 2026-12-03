// Flujo de cobro por transferencia contra PostgreSQL real.
// Requiere DATABASE_URL con las migraciones aplicadas (en CI: servicio postgres).
// Crea sus propios datos con un prefijo único y no depende de nada existente.

import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createRequire } from 'node:module'

const hayBD = !!process.env.DATABASE_URL
const req = createRequire(import.meta.url)
const marca = `t${Date.now()}`

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let prisma: any, R: typeof import('../../server/utils/recibos'), M: typeof import('../../server/utils/morosos')
let admin: { id: string, email: string }, socioId: string, fichero: (dueño: string) => Promise<string>

async function recibo(userId: string, n: number, estado = 'PENDING', importe = 20) {
  return prisma.receipt.create({
    data: {
      number: `${marca}-${n}`, fiscalYear: 2026, concept: `Cuota test ${n}`, userId,
      baseAmount: importe, totalAmount: importe, dueDate: new Date('2026-01-15'), status: estado, isLocked: false,
    },
  })
}

describe.skipIf(!hayBD)('flujo de cobro (integración)', () => {
  beforeAll(async () => {
    const { PrismaClient } = await import('../../prisma/generated/client')
    const { PrismaPg } = req('@prisma/adapter-pg')
    const pg = req('pg')
    prisma = new PrismaClient({ adapter: new PrismaPg(new pg.Pool({ connectionString: process.env.DATABASE_URL })) })
    // Auto-imports de Nitro que usan los utils
    Object.assign(globalThis, {
      prisma,
      createError: (o: { statusCode: number, message: string }) => Object.assign(new Error(o.message), o),
    })
    R = await import('../../server/utils/recibos')
    Object.assign(globalThis, R) // morosos.ts usa ESTADOS_SIN_PAGAR por auto-import
    M = await import('../../server/utils/morosos')

    const tipo = await prisma.membershipType.upsert({
      where: { type: 'NORMAL' }, update: {}, create: { type: 'NORMAL', name: 'Socio Normal', monthlyFee: 20 },
    })
    admin = await prisma.user.create({ data: { email: `${marca}-admin@test.local`, role: 'ADMIN', isActive: true } })
    const socio = await prisma.user.create({
      data: { email: `${marca}-socio@test.local`, role: 'USER', isActive: true, memberTypeId: tipo.id },
    })
    socioId = socio.id
    let i = 0
    fichero = async (dueño: string) => (await prisma.file.create({
      data: { name: 'j.png', mime: 'image/png', size: 1, path: `/uploads/receipts/${marca}-${i++}.png`, checksum: 'x', ownerId: dueño },
    })).id
  })

  afterAll(async () => { await prisma?.$disconnect() })

  it('pagar por transferencia deja los recibos EN TRÁMITE con una sola tarea para la junta', async () => {
    const [a, b] = [await recibo(socioId, 1), await recibo(socioId, 2)]
    const envio = await R.registrarPagoTransferencia(socioId, [a.id, b.id], await fichero(socioId))
    const tarea = await prisma.task.findUnique({ where: { id: envio.tareaId }, include: { validationReceipts: true, assignees: true } })
    expect(tarea.validationReceipts).toHaveLength(2)
    expect(tarea.validationReceipts.every((r: { status: string }) => r.status === 'IN_PROCESS')).toBe(true)
    expect(tarea.assignees.length).toBeGreaterThan(0)

    // Enviar otra vez los mismos recibos → 409
    await expect(R.registrarPagoTransferencia(socioId, [a.id], await fichero(socioId))).rejects.toMatchObject({ statusCode: 409 })

    // Validar uno: la tarea sigue abierta; rechazar el otro: se cierra
    await R.validarPago(a.id, admin, 'comprobado')
    expect((await prisma.task.findUnique({ where: { id: envio.tareaId } })).status).not.toBe('RESUELTA')
    await R.rechazarPago(b.id, admin, 'El importe no coincide')
    expect((await prisma.task.findUnique({ where: { id: envio.tareaId } })).status).toBe('RESUELTA')

    const [ra, rb] = await Promise.all([a.id, b.id].map(id => prisma.receipt.findUnique({ where: { id } })))
    expect(ra.status).toBe('FULLY_PAID')
    expect(Number(ra.paidAmount)).toBe(20)
    expect(await prisma.accountingEntry.count({ where: { receiptId: a.id } })).toBe(1)
    expect(rb.status).toBe('RETURNED')
    expect(rb.rejectionReason).toBe('El importe no coincide')
  })

  it('no acepta justificantes de otro usuario', async () => {
    const r = await recibo(socioId, 3)
    await expect(R.registrarPagoTransferencia(socioId, [r.id], await fichero(admin.id))).rejects.toMatchObject({ statusCode: 400 })
  })

  it('validar dos veces (o a la vez) solo cobra una vez', async () => {
    const r = await recibo(socioId, 4)
    await R.registrarPagoTransferencia(socioId, [r.id], await fichero(socioId))
    const res = await Promise.allSettled([R.validarPago(r.id, admin), R.validarPago(r.id, admin)])
    expect(res.filter(x => x.status === 'fulfilled')).toHaveLength(1)
    expect(await prisma.accountingEntry.count({ where: { receiptId: r.id } })).toBe(1)
    await expect(R.validarPago(r.id, admin)).rejects.toMatchObject({ statusCode: 409 })
  })

  it('un recibo devuelto se puede volver a pagar', async () => {
    const r = await recibo(socioId, 5)
    await R.registrarPagoTransferencia(socioId, [r.id], await fichero(socioId))
    await R.rechazarPago(r.id, admin, 'Falta el concepto')
    await R.registrarPagoTransferencia(socioId, [r.id], await fichero(socioId))
    expect((await prisma.receipt.findUnique({ where: { id: r.id } })).status).toBe('IN_PROCESS')
  })

  it('la generación mensual es idempotente y deja las cuotas sin publicar', async () => {
    const g1 = await R.generarRecibosMensuales(2030, 3)
    const g2 = await R.generarRecibosMensuales(2030, 3)
    expect(g1.generados).toBeGreaterThan(0)
    expect(g2.generados).toBe(0)
    const delSocio = await prisma.receipt.findMany({ where: { userId: socioId, fiscalYear: 2030 } })
    expect(delSocio).toHaveLength(1)
    expect(delSocio[0].isLocked).toBe(true)
    expect(delSocio[0].dueDate.toISOString().slice(0, 10)).toBe('2030-04-15')
  })

  it('deuda y morosos cuentan los recibos devueltos y vencidos, no los que están en trámite', async () => {
    const d = await R.resumenDeuda(socioId)
    // Sin pagar: 2 (devuelto) y 3 (pendiente) → 40 €; en trámite: 5 → 20 €; 2030 está bloqueado
    expect(d.deuda).toBe(40)
    expect(d.enTramite).toBe(20)
    const morosos = await M.obtenerMorosos(new Date('2026-06-01'))
    expect(JSON.stringify(morosos)).toContain(socioId)
  })
})
