// server/utils/recibos.ts
// Máquina de estados de los recibos y operaciones de tesorería.
//
//   (generado) PENDING, isLocked=true   → la junta lo desbloquea → visible para el socio
//   PENDING | RETURNED  → el socio envía justificante    → IN_PROCESS ("en trámite")
//   IN_PROCESS          → la junta valida                → FULLY_PAID (+ asiento contable)
//   IN_PROCESS          → la junta rechaza (con motivo)  → RETURNED (el socio puede reintentar)
//
// Todas las transiciones usan updateMany con el estado esperado en el WHERE:
// si dos personas actúan a la vez, solo una transición tiene efecto.

import type { Prisma } from '../../prisma/generated/client'
import {
  ReceiptStatus,
  ReceiptType,
  PaymentMethod,
  TaskStatus,
  TaskType,
  Role,
} from '../../prisma/generated/client'

/** Estados con importe pendiente de pago por parte del socio. */
export const ESTADOS_SIN_PAGAR: ReceiptStatus[] = [
  ReceiptStatus.PENDING,
  ReceiptStatus.RETURNED,
  ReceiptStatus.PARTIALLY_PAID,
]

/** Estados desde los que el socio puede enviar un justificante. */
export const ESTADOS_PAGABLES: ReceiptStatus[] = [ReceiptStatus.PENDING, ReceiptStatus.RETURNED]

export const ESTADO_EN_TRAMITE = ReceiptStatus.IN_PROCESS

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio',
  'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']

/** Importe pendiente de un recibo (total - pagado), en euros. */
export function importePendiente(r: { totalAmount: Prisma.Decimal | number, paidAmount: Prisma.Decimal | number }) {
  return Math.round((Number(r.totalAmount) - Number(r.paidAmount)) * 100) / 100
}

/** Resumen de deuda de un socio (o de todos si no se indica). */
export async function resumenDeuda(userId?: string) {
  const base = { deletedAt: null, isLocked: false, ...(userId && { userId }) }
  const [sinPagar, enTramite] = await Promise.all([
    prisma.receipt.findMany({
      where: { ...base, status: { in: ESTADOS_SIN_PAGAR } },
      select: { totalAmount: true, paidAmount: true },
    }),
    prisma.receipt.aggregate({
      where: { ...base, status: ESTADO_EN_TRAMITE },
      _sum: { totalAmount: true },
      _count: { id: true },
    }),
  ])
  return {
    deuda: Math.round(sinPagar.reduce((s, r) => s + importePendiente(r), 0) * 100) / 100,
    recibosSinPagar: sinPagar.length,
    enTramite: Number(enTramite._sum.totalAmount ?? 0),
    recibosEnTramite: enTramite._count.id,
  }
}

async function idsJuntaActiva(tx: Prisma.TransactionClient) {
  const admins = await tx.user.findMany({
    where: { role: { in: [Role.ADMIN, Role.ROOT] }, isActive: true },
    select: { id: true },
  })
  return admins.map(a => a.id)
}

/**
 * El socio envía un justificante de transferencia para uno o varios recibos.
 * Crea un pago por recibo y UNA tarea de validación para la junta.
 */
export async function registrarPagoTransferencia(userId: string, receiptIds: string[], fileId: string) {
  return prisma.$transaction(async (tx) => {
    const recibos = await tx.receipt.findMany({
      where: {
        id: { in: receiptIds },
        userId,
        status: { in: ESTADOS_PAGABLES },
        isLocked: false,
        deletedAt: null,
      },
      include: { user: { select: { firstName: true, lastName: true, email: true } } },
      orderBy: { dueDate: 'asc' },
    })

    if (recibos.length !== receiptIds.length) {
      throw createError({ statusCode: 409, message: 'Algunos recibos ya no están pendientes de pago. Recarga la página.' })
    }

    const archivo = await tx.file.findFirst({ where: { id: fileId, ownerId: userId }, select: { name: true } })
    if (!archivo) {
      throw createError({ statusCode: 400, message: 'Justificante no encontrado' })
    }

    const admins = await idsJuntaActiva(tx)
    if (admins.length === 0) {
      throw createError({ statusCode: 503, message: 'No hay nadie de la junta disponible para validar el pago' })
    }

    // Transición atómica: si otro envío se ha adelantado, no se hace nada
    const { count } = await tx.receipt.updateMany({
      where: { id: { in: receiptIds }, status: { in: ESTADOS_PAGABLES } },
      data: { status: ESTADO_EN_TRAMITE, rejectionReason: null },
    })
    if (count !== receiptIds.length) {
      throw createError({ statusCode: 409, message: 'Algunos recibos ya se han enviado. Recarga la página.' })
    }

    const socio = recibos[0]!.user
    const nombre = [socio.firstName, socio.lastName].filter(Boolean).join(' ') || socio.email
    const total = recibos.reduce((s, r) => s + importePendiente(r), 0)

    const tarea = await tx.task.create({
      data: {
        shortDesc: `Validar pago de ${nombre} - ${recibos.length} recibo(s), ${total.toFixed(2)} €`,
        longDesc:
          `${nombre} (${socio.email}) ha enviado un justificante de transferencia.\n\n` +
          recibos.map(r => `- ${r.number}: ${r.concept} (${importePendiente(r).toFixed(2)} €)`).join('\n') +
          `\n\nJustificante: ${archivo.name}\n\nValida o rechaza cada recibo desde Tesorería.`,
        type: TaskType.URGENTE,
        status: TaskStatus.CREADA,
        creatorId: userId,
        startDate: new Date(),
        assignees: { create: admins.map(id => ({ userId: id })) },
      },
    })

    for (const recibo of recibos) {
      const receiptFile = await tx.receiptFile.create({
        data: { receiptId: recibo.id, fileId, fileType: 'transfer_receipt' },
      })
      await tx.payment.create({
        data: {
          receiptId: recibo.id,
          amount: importePendiente(recibo),
          method: PaymentMethod.TRANSFERENCIA,
          receiptFileId: receiptFile.id,
        },
      })
    }

    await tx.receipt.updateMany({
      where: { id: { in: receiptIds } },
      data: { validationTaskId: tarea.id },
    })

    return { recibos: recibos.length, total, tareaId: tarea.id }
  })
}

/** Cierra las tareas de validación cuando ya no les quedan recibos en trámite. */
async function cerrarTareasSinPendientes(
  tx: Prisma.TransactionClient,
  recibo: { id: string, validationTaskId: string | null },
  adminId: string,
  nota: string,
) {
  const tareas = await tx.task.findMany({
    where: {
      status: { not: TaskStatus.RESUELTA },
      OR: [
        ...(recibo.validationTaskId ? [{ id: recibo.validationTaskId }] : []),
        { receiptId: recibo.id }, // formato antiguo
      ],
    },
    select: { id: true, longDesc: true },
  })

  for (const tarea of tareas) {
    const quedan = await tx.receipt.count({
      where: { validationTaskId: tarea.id, status: ESTADO_EN_TRAMITE },
    })
    const resuelta = quedan === 0
    await tx.task.update({
      where: { id: tarea.id },
      data: {
        longDesc: `${tarea.longDesc ?? ''}\n\n${nota}`,
        validatorId: adminId,
        ...(resuelta && { status: TaskStatus.RESUELTA, resolvedAt: new Date() }),
      },
    })
  }
}

async function recibosEnTramite(tx: Prisma.TransactionClient, receiptId: string) {
  const recibo = await tx.receipt.findFirst({
    where: { id: receiptId, deletedAt: null },
    include: { payments: { orderBy: { paymentDate: 'desc' }, take: 1 } },
  })
  if (!recibo) throw createError({ statusCode: 404, message: 'Recibo no encontrado' })
  if (recibo.status !== ESTADO_EN_TRAMITE) {
    throw createError({ statusCode: 409, message: 'El recibo no está en trámite (puede que otra persona ya lo haya gestionado)' })
  }
  return recibo
}

const fechaHoy = () => new Date().toLocaleDateString('es-ES')

/** La junta valida el pago: FULLY_PAID + asiento contable. */
export async function validarPago(receiptId: string, admin: { id: string, email: string }, notas?: string) {
  return prisma.$transaction(async (tx) => {
    const recibo = await recibosEnTramite(tx, receiptId)

    const { count } = await tx.receipt.updateMany({
      where: { id: receiptId, status: ESTADO_EN_TRAMITE },
      data: {
        status: ReceiptStatus.FULLY_PAID,
        paidAmount: recibo.totalAmount,
        paymentDate: new Date(),
        validatedAt: new Date(),
        validatedById: admin.id,
        rejectionReason: null,
      },
    })
    if (count === 0) throw createError({ statusCode: 409, message: 'El recibo ya ha sido gestionado' })

    const pago = recibo.payments[0]
    if (pago) {
      await tx.payment.update({
        where: { id: pago.id },
        data: {
          registeredById: admin.id,
          ...(notas && { reference: [pago.reference, `Notas: ${notas}`].filter(Boolean).join(' | ') }),
        },
      })
    }

    const ahora = new Date()
    await tx.accountingEntry.create({
      data: {
        fiscalYear: ahora.getFullYear(),
        month: ahora.getMonth() + 1,
        entryType: 'INCOME',
        category: 'INCOME_FEES',
        concept: `Cobro recibo ${recibo.number} - ${recibo.concept}`,
        amount: importePendiente(recibo),
        reference: recibo.number,
        userId: recibo.userId,
        receiptId: recibo.id,
      },
    })

    await cerrarTareasSinPendientes(tx, recibo, admin.id,
      `✅ ${recibo.number} VALIDADO el ${fechaHoy()} por ${admin.email}${notas ? ` - ${notas}` : ''}`)

    return { id: recibo.id, number: recibo.number, status: ReceiptStatus.FULLY_PAID }
  })
}

/** La junta rechaza el pago: RETURNED con motivo. El socio puede volver a enviarlo. */
export async function rechazarPago(receiptId: string, admin: { id: string, email: string }, motivo: string) {
  return prisma.$transaction(async (tx) => {
    const recibo = await recibosEnTramite(tx, receiptId)

    const { count } = await tx.receipt.updateMany({
      where: { id: receiptId, status: ESTADO_EN_TRAMITE },
      data: { status: ReceiptStatus.RETURNED, returnedAt: new Date(), rejectionReason: motivo },
    })
    if (count === 0) throw createError({ statusCode: 409, message: 'El recibo ya ha sido gestionado' })

    const pago = recibo.payments[0]
    if (pago) {
      await tx.payment.update({
        where: { id: pago.id },
        data: { registeredById: admin.id, reference: `RECHAZADO: ${motivo}` },
      })
    }

    await cerrarTareasSinPendientes(tx, recibo, admin.id,
      `❌ ${recibo.number} RECHAZADO el ${fechaHoy()} por ${admin.email} - ${motivo}`)

    return { id: recibo.id, number: recibo.number, status: ReceiptStatus.RETURNED }
  })
}

/**
 * Genera los recibos de cuota de un mes para los socios activos con tipo de socio.
 * Idempotente: si un socio ya tiene la cuota de ese mes, no se duplica.
 * Los recibos se crean bloqueados (no visibles) salvo que se pida lo contrario.
 */
export async function generarRecibosMensuales(anio: number, mes: number, opciones: { desbloquear?: boolean } = {}) {
  const inicio = new Date(Date.UTC(anio, mes - 1, 1))
  const fin = new Date(Date.UTC(anio, mes, 1))
  const emision = new Date(Date.UTC(anio, mes - 1, 25))
  const vencimiento = new Date(Date.UTC(anio, mes, 15)) // día 15 del mes siguiente

  const socios = await prisma.user.findMany({
    where: { isActive: true, role: Role.USER, memberTypeId: { not: null } },
    include: { memberType: true },
  })

  let generados = 0
  let pagadosAutomaticamente = 0
  let importeTotal = 0

  await prisma.$transaction(async (tx) => {
    for (const socio of socios) {
      const existe = await tx.receipt.findFirst({
        where: {
          userId: socio.id,
          type: ReceiptType.MONTHLY_FEE,
          issueDate: { gte: inicio, lt: fin },
          deletedAt: null,
        },
        select: { id: true },
      })
      if (existe) continue

      const cuota = socio.memberType!.monthlyFee
      const gratis = cuota.equals(0)

      // Formato existente: 2025-012-xxxx (año-mes-últimos 4 del id del socio)
      let numero = `${anio}-${String(mes).padStart(3, '0')}-${socio.id.slice(-4)}`
      if (await tx.receipt.findFirst({ where: { number: numero, fiscalYear: anio }, select: { id: true } })) {
        numero = `${numero}-${socio.id.slice(0, 4)}`
      }

      await tx.receipt.create({
        data: {
          number: numero,
          fiscalYear: anio,
          type: ReceiptType.MONTHLY_FEE,
          concept: `Cuota ${socio.memberType!.type} ${MESES[mes - 1]} ${anio}`,
          baseAmount: cuota,
          totalAmount: cuota,
          paidAmount: gratis ? cuota : 0,
          status: gratis ? ReceiptStatus.FULLY_PAID : ReceiptStatus.PENDING,
          isLocked: !opciones.desbloquear,
          issueDate: emision,
          dueDate: vencimiento,
          paymentDate: gratis ? new Date() : null,
          userId: socio.id,
        },
      })
      generados++
      if (gratis) pagadosAutomaticamente++
      importeTotal += Number(cuota)
    }
  })

  return { anio, mes, socios: socios.length, generados, pagadosAutomaticamente, importeTotal }
}
