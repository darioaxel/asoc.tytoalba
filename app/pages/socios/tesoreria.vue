<script setup lang="ts">
// Tesorería (junta): validar pagos, publicar recibos y generar cuotas.
import { toast } from 'vue-sonner'
import { Check, X, FileText, RefreshCw, Unlock, CalendarPlus, Loader2 } from 'lucide-vue-next'

definePageMeta({
  middleware: ['auth'],
  layout: 'dashboard',
  roles: ['ADMIN', 'ROOT'],
})

useHead({ title: 'Tesorería' })

interface ReciboEnTramite {
  id: string
  number: string
  concept: string
  dueDate: string
  totalAmount: number
  paymentDate: string | null
  user: { id: string, firstName: string | null, lastName: string | null, email: string }
  justificante: { id: string, name: string, path: string, mime: string } | null
}

interface ReciboBloqueado {
  id: string
  number: string
  concept: string
  issueDate: string
  totalAmount: number
  status: string
  socio: string
}

interface Estadisticas {
  summary: { totalReceipts: number, totalAmount: number, locked: number }
  byStatus: Record<'pending' | 'underReview' | 'partial' | 'paid' | 'returned', { count: number, amount: number }>
  collectionRate: number
}

const route = useRoute()
const pestana = ref(String(route.query.tab ?? 'validar'))

const anioActual = new Date().getFullYear()

// --- Datos ---------------------------------------------------------------
const { data: pendientes, pending: cargandoPendientes, refresh: refrescarPendientes } =
  await useLazyFetch<{ receipts: ReciboEnTramite[], stats: { count: number, totalAmount: number } }>(
    '/api/admin/receipts/pending', { query: { limit: 100 } },
  )
const { data: bloqueados, pending: cargandoBloqueados, refresh: refrescarBloqueados } =
  await useLazyFetch<ReciboBloqueado[]>('/api/admin/receipts/locked')
const { data: estadisticas, refresh: refrescarEstadisticas } =
  await useLazyFetch<Estadisticas>('/api/admin/receipts/stats', { query: { year: anioActual } })

const refrescarTodo = () => Promise.all([refrescarPendientes(), refrescarBloqueados(), refrescarEstadisticas()])

// --- Utilidades ----------------------------------------------------------
const formatoMoneda = (n: number) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(n)
const formatoFecha = (d: string | null) => (d ? new Date(d).toLocaleDateString('es-ES') : '—')
const nombreSocio = (u: ReciboEnTramite['user']) => [u.firstName, u.lastName].filter(Boolean).join(' ') || u.email
const mensajeError = (e: unknown) =>
  (e as { data?: { message?: string } })?.data?.message || 'Ha ocurrido un error inesperado'

// --- Validar / rechazar --------------------------------------------------
const procesando = ref<string | null>(null)

async function validar(recibo: ReciboEnTramite) {
  procesando.value = recibo.id
  try {
    const r = await $fetch<{ message: string }>('/api/admin/receipts/validate', {
      method: 'POST',
      body: { receiptId: recibo.id },
    })
    toast.success(r.message)
    await refrescarTodo()
  } catch (e) {
    toast.error('No se pudo validar', { description: mensajeError(e) })
  } finally {
    procesando.value = null
  }
}

const dialogoRechazo = ref(false)
const reciboARechazar = ref<ReciboEnTramite | null>(null)
const motivo = ref('')

function abrirRechazo(recibo: ReciboEnTramite) {
  reciboARechazar.value = recibo
  motivo.value = ''
  dialogoRechazo.value = true
}

async function confirmarRechazo() {
  if (!reciboARechazar.value || motivo.value.trim().length < 5) return
  procesando.value = reciboARechazar.value.id
  try {
    const r = await $fetch<{ message: string }>('/api/admin/receipts/reject', {
      method: 'POST',
      body: { receiptId: reciboARechazar.value.id, reason: motivo.value.trim() },
    })
    toast.success(r.message)
    dialogoRechazo.value = false
    await refrescarTodo()
  } catch (e) {
    toast.error('No se pudo rechazar', { description: mensajeError(e) })
  } finally {
    procesando.value = null
  }
}

// --- Publicar (desbloquear) ----------------------------------------------
const seleccionados = ref<string[]>([])
const todosSeleccionados = computed(() =>
  !!bloqueados.value?.length && seleccionados.value.length === bloqueados.value.length,
)

function alternarTodos(marcar: boolean | 'indeterminate') {
  seleccionados.value = marcar === true ? (bloqueados.value ?? []).map(r => r.id) : []
}

function alternar(id: string, marcar: boolean | 'indeterminate') {
  seleccionados.value = marcar === true
    ? [...seleccionados.value, id]
    : seleccionados.value.filter(x => x !== id)
}

const publicando = ref(false)
async function publicar() {
  if (!seleccionados.value.length) return
  publicando.value = true
  try {
    const r = await $fetch<{ message: string }>('/api/admin/receipts/unlock', {
      method: 'POST',
      body: { receiptIds: seleccionados.value },
    })
    toast.success(r.message)
    seleccionados.value = []
    await refrescarTodo()
  } catch (e) {
    toast.error('No se pudieron publicar', { description: mensajeError(e) })
  } finally {
    publicando.value = false
  }
}

// --- Generar cuotas -----------------------------------------------------
const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio',
  'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']
const hoy = new Date()
const anioGenerar = ref(String(hoy.getFullYear()))
const mesGenerar = ref(String(hoy.getMonth() + 1))
const publicarAlGenerar = ref(false)
const generando = ref(false)

async function generar() {
  generando.value = true
  try {
    const r = await $fetch<{ message: string }>('/api/admin/receipts/generate', {
      method: 'POST',
      body: { year: Number(anioGenerar.value), month: Number(mesGenerar.value), unlock: publicarAlGenerar.value },
    })
    toast.success(r.message)
    await refrescarTodo()
  } catch (e) {
    toast.error('No se pudieron generar los recibos', { description: mensajeError(e) })
  } finally {
    generando.value = false
  }
}
</script>

<template>
  <div class="container mx-auto flex flex-col gap-6 px-4 py-8">
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 class="text-3xl font-bold tracking-tight">
          Tesorería
        </h1>
        <p class="text-muted-foreground">
          Valida los pagos de los socios, publica recibos y genera las cuotas mensuales.
        </p>
      </div>
      <Button variant="outline" size="sm" @click="refrescarTodo">
        <RefreshCw class="mr-2 size-4" />
        Actualizar
      </Button>
    </div>

    <!-- Resumen del año -->
    <div v-if="estadisticas" class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Card>
        <CardHeader class="pb-2">
          <CardDescription>Por validar</CardDescription>
          <CardTitle class="text-2xl">
            {{ pendientes?.stats.count ?? 0 }} · {{ formatoMoneda(pendientes?.stats.totalAmount ?? 0) }}
          </CardTitle>
        </CardHeader>
      </Card>
      <Card>
        <CardHeader class="pb-2">
          <CardDescription>Pendiente de cobro {{ anioActual }}</CardDescription>
          <CardTitle class="text-2xl">
            {{ formatoMoneda(estadisticas.byStatus.pending.amount + estadisticas.byStatus.returned.amount) }}
          </CardTitle>
        </CardHeader>
      </Card>
      <Card>
        <CardHeader class="pb-2">
          <CardDescription>Cobrado {{ anioActual }}</CardDescription>
          <CardTitle class="text-2xl">
            {{ formatoMoneda(estadisticas.byStatus.paid.amount) }}
          </CardTitle>
        </CardHeader>
      </Card>
      <Card>
        <CardHeader class="pb-2">
          <CardDescription>Tasa de cobro {{ anioActual }}</CardDescription>
          <CardTitle class="text-2xl">
            {{ estadisticas.collectionRate }} %
          </CardTitle>
        </CardHeader>
      </Card>
    </div>

    <Tabs v-model="pestana">
      <TabsList>
        <TabsTrigger value="validar">
          Validar pagos
          <Badge v-if="pendientes?.stats.count" variant="warning" class="ml-2">
            {{ pendientes.stats.count }}
          </Badge>
        </TabsTrigger>
        <TabsTrigger value="publicar">
          Publicar recibos
          <Badge v-if="bloqueados?.length" variant="secondary" class="ml-2">
            {{ bloqueados.length }}
          </Badge>
        </TabsTrigger>
        <TabsTrigger value="generar">
          Generar cuotas
        </TabsTrigger>
      </TabsList>

      <!-- VALIDAR -->
      <TabsContent value="validar">
        <Card>
          <CardHeader>
            <CardTitle>Pagos en trámite</CardTitle>
            <CardDescription>
              Comprueba que la transferencia ha llegado al banco antes de validar. Al rechazar, el socio verá el motivo y podrá volver a enviar el justificante.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div v-if="cargandoPendientes && !pendientes" class="flex justify-center py-10">
              <Loader2 class="size-6 animate-spin text-muted-foreground" />
            </div>
            <p v-else-if="!pendientes?.receipts.length" class="py-10 text-center text-muted-foreground">
              No hay pagos pendientes de validar.
            </p>
            <Table v-else>
              <TableHeader>
                <TableRow>
                  <TableHead>Socio</TableHead>
                  <TableHead>Recibo</TableHead>
                  <TableHead>Enviado</TableHead>
                  <TableHead class="text-right">
                    Importe
                  </TableHead>
                  <TableHead>Justificante</TableHead>
                  <TableHead class="text-right">
                    Acciones
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow v-for="recibo in pendientes.receipts" :key="recibo.id">
                  <TableCell>
                    <div class="font-medium">
                      {{ nombreSocio(recibo.user) }}
                    </div>
                    <div class="text-xs text-muted-foreground">
                      {{ recibo.user.email }}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div class="font-medium">
                      {{ recibo.number }}
                    </div>
                    <div class="text-xs text-muted-foreground">
                      {{ recibo.concept }}
                    </div>
                  </TableCell>
                  <TableCell>{{ formatoFecha(recibo.paymentDate) }}</TableCell>
                  <TableCell class="text-right font-medium">
                    {{ formatoMoneda(recibo.totalAmount) }}
                  </TableCell>
                  <TableCell>
                    <a
                      v-if="recibo.justificante"
                      :href="recibo.justificante.path"
                      target="_blank"
                      rel="noopener"
                      class="inline-flex items-center gap-1 text-sm text-primary hover:underline"
                    >
                      <FileText class="size-4" />
                      Ver
                    </a>
                    <span v-else class="text-sm text-muted-foreground">Sin archivo</span>
                  </TableCell>
                  <TableCell class="text-right">
                    <div class="flex justify-end gap-2">
                      <Button size="sm" :disabled="procesando === recibo.id" @click="validar(recibo)">
                        <Loader2 v-if="procesando === recibo.id" class="mr-1 size-4 animate-spin" />
                        <Check v-else class="mr-1 size-4" />
                        Validar
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        :disabled="procesando === recibo.id"
                        @click="abrirRechazo(recibo)"
                      >
                        <X class="mr-1 size-4" />
                        Rechazar
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </TabsContent>

      <!-- PUBLICAR -->
      <TabsContent value="publicar">
        <Card>
          <CardHeader class="flex flex-row flex-wrap items-start justify-between gap-4">
            <div class="space-y-1.5">
              <CardTitle>Recibos sin publicar</CardTitle>
              <CardDescription>
                Los recibos generados no son visibles para los socios hasta que los publicas.
              </CardDescription>
            </div>
            <Button :disabled="!seleccionados.length || publicando" @click="publicar">
              <Loader2 v-if="publicando" class="mr-2 size-4 animate-spin" />
              <Unlock v-else class="mr-2 size-4" />
              Publicar {{ seleccionados.length || '' }}
            </Button>
          </CardHeader>
          <CardContent>
            <div v-if="cargandoBloqueados && !bloqueados" class="flex justify-center py-10">
              <Loader2 class="size-6 animate-spin text-muted-foreground" />
            </div>
            <p v-else-if="!bloqueados?.length" class="py-10 text-center text-muted-foreground">
              No hay recibos pendientes de publicar.
            </p>
            <Table v-else>
              <TableHeader>
                <TableRow>
                  <TableHead class="w-10">
                    <Checkbox
                      :model-value="todosSeleccionados"
                      aria-label="Seleccionar todos"
                      @update:model-value="alternarTodos"
                    />
                  </TableHead>
                  <TableHead>Socio</TableHead>
                  <TableHead>Recibo</TableHead>
                  <TableHead>Emisión</TableHead>
                  <TableHead class="text-right">
                    Importe
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow v-for="recibo in bloqueados" :key="recibo.id">
                  <TableCell>
                    <Checkbox
                      :model-value="seleccionados.includes(recibo.id)"
                      :aria-label="`Seleccionar ${recibo.number}`"
                      @update:model-value="(v) => alternar(recibo.id, v)"
                    />
                  </TableCell>
                  <TableCell>{{ recibo.socio }}</TableCell>
                  <TableCell>
                    <div class="font-medium">
                      {{ recibo.number }}
                    </div>
                    <div class="text-xs text-muted-foreground">
                      {{ recibo.concept }}
                    </div>
                  </TableCell>
                  <TableCell>{{ formatoFecha(recibo.issueDate) }}</TableCell>
                  <TableCell class="text-right">
                    {{ formatoMoneda(recibo.totalAmount) }}
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </TabsContent>

      <!-- GENERAR -->
      <TabsContent value="generar">
        <Card class="max-w-xl">
          <CardHeader>
            <CardTitle>Generar cuotas mensuales</CardTitle>
            <CardDescription>
              Crea un recibo por socio activo según su tipo de socio. Si un socio ya tiene la cuota de ese mes, no se duplica. Las cuotas de 0 € se marcan como pagadas.
            </CardDescription>
          </CardHeader>
          <CardContent class="grid gap-4">
            <div class="grid grid-cols-2 gap-4">
              <div class="grid gap-2">
                <Label for="mes">Mes</Label>
                <Select v-model="mesGenerar">
                  <SelectTrigger id="mes" class="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem v-for="(nombre, i) in MESES" :key="nombre" :value="String(i + 1)">
                      {{ nombre }}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div class="grid gap-2">
                <Label for="anio">Año</Label>
                <Select v-model="anioGenerar">
                  <SelectTrigger id="anio" class="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem v-for="a in [anioActual - 1, anioActual, anioActual + 1]" :key="a" :value="String(a)">
                      {{ a }}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div class="flex items-center gap-2">
              <Checkbox id="publicar" v-model="publicarAlGenerar" />
              <Label for="publicar" class="font-normal">
                Publicarlos ya (visibles para los socios)
              </Label>
            </div>
          </CardContent>
          <CardFooter>
            <Button :disabled="generando" @click="generar">
              <Loader2 v-if="generando" class="mr-2 size-4 animate-spin" />
              <CalendarPlus v-else class="mr-2 size-4" />
              Generar {{ MESES[Number(mesGenerar) - 1] }} {{ anioGenerar }}
            </Button>
          </CardFooter>
        </Card>
      </TabsContent>
    </Tabs>

    <!-- Diálogo de rechazo -->
    <Dialog v-model:open="dialogoRechazo">
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Rechazar pago</DialogTitle>
          <DialogDescription>
            Recibo {{ reciboARechazar?.number }}. El socio verá este motivo y podrá volver a enviar el justificante.
          </DialogDescription>
        </DialogHeader>
        <div class="grid gap-2">
          <Label for="motivo">Motivo</Label>
          <Textarea
            id="motivo"
            v-model="motivo"
            placeholder="Ej.: el importe de la transferencia no coincide con el recibo"
            maxlength="500"
          />
          <p v-if="motivo && motivo.trim().length < 5" class="text-xs text-destructive">
            Escribe al menos 5 caracteres.
          </p>
        </div>
        <DialogFooter>
          <Button variant="outline" @click="dialogoRechazo = false">
            Cancelar
          </Button>
          <Button
            variant="destructive"
            :disabled="motivo.trim().length < 5 || procesando === reciboARechazar?.id"
            @click="confirmarRechazo"
          >
            Rechazar pago
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>
