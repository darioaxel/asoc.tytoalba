// composables/useMyReceipts.ts
// Recibos del socio (GET /api/receipts/my) y utilidades de presentación de estados.

import { ref } from 'vue'
import type { BadgeVariants } from '@/components/ui/badge'

export type EstadoRecibo = 'PENDING' | 'IN_PROCESS' | 'PARTIALLY_PAID' | 'FULLY_PAID' | 'RETURNED'

export interface Receipt {
  id: string
  number: string
  fiscalYear: number
  concept: string
  totalAmount: number
  paidAmount: number
  status: EstadoRecibo
  isLocked: boolean
  issueDate: string
  dueDate: string
  paymentDate?: string | null
  rejectionReason?: string | null
  receiptFiles: Array<{
    file: { name: string, path: string }
  }>
}

export interface ReceiptsResponse {
  receipts: Receipt[]
  debt: number
  inProcess: number
  year: number
  availableYears: number[]
}

const ETIQUETAS: Record<EstadoRecibo, string> = {
  PENDING: 'Pendiente',
  IN_PROCESS: 'En trámite',
  PARTIALLY_PAID: 'Pago parcial',
  FULLY_PAID: 'Pagado',
  RETURNED: 'Devuelto',
}

const VARIANTES: Record<EstadoRecibo, BadgeVariants['variant']> = {
  PENDING: 'destructive',
  IN_PROCESS: 'warning',
  PARTIALLY_PAID: 'warning',
  FULLY_PAID: 'success',
  RETURNED: 'destructive',
}

export const getStatusLabel = (status: string) => ETIQUETAS[status as EstadoRecibo] ?? status
export const getStatusVariant = (status: string) => VARIANTES[status as EstadoRecibo] ?? 'default'

/** El socio puede enviar justificante para recibos pendientes o devueltos. */
export const sePuedePagar = (r: Pick<Receipt, 'status' | 'isLocked'>) =>
  !r.isLocked && (r.status === 'PENDING' || r.status === 'RETURNED')

export function useMyReceipts() {
  const receipts = ref<Receipt[]>([])
  const debt = ref(0)
  const inProcess = ref(0)
  const currentYear = new Date().getFullYear()
  const selectedYear = ref(currentYear)
  const availableYears = ref<number[]>([currentYear])
  const loading = ref(false)

  const pendingReceipts = computed(() => receipts.value.filter(sePuedePagar))

  const fetchReceipts = async (year: number) => {
    loading.value = true
    try {
      const data = await $fetch<ReceiptsResponse>('/api/receipts/my', { query: { year } })
      receipts.value = data.receipts
      debt.value = data.debt
      inProcess.value = data.inProcess
      availableYears.value = data.availableYears
      selectedYear.value = year
    } finally {
      loading.value = false
    }
  }

  return {
    receipts,
    debt,
    inProcess,
    currentYear,
    selectedYear,
    availableYears,
    pendingReceipts,
    loading,
    fetchReceipts,
    getStatusLabel,
    getStatusVariant,
  }
}
