<!-- Verificación anti-bots (ALTCHA): prueba de trabajo en el navegador, sin cookies
     ni servicios externos. Se resuelve sola mientras la persona rellena el formulario.
     v-model = payload que hay que enviar al servidor (vacío si aún no está verificado). -->
<script setup lang="ts">
const props = defineProps<{ reto: string }>()
const payload = defineModel<string>({ default: '' })

interface WidgetAltcha extends HTMLElement {
  reset: () => void
  verify: () => void
}
const widget = ref<WidgetAltcha | null>(null)
const cargado = ref(false)

function alCambiarEstado(ev: Event) {
  const { state, payload: p } = (ev as CustomEvent<{ state: string, payload?: string }>).detail
  payload.value = state === 'verified' && p ? p : ''
}

onMounted(async () => {
  // Solo en el navegador: el web component usa window y Web Workers
  await import('altcha')
  await import('altcha/i18n/es-es')
  cargado.value = true
  await nextTick()
  widget.value?.addEventListener('statechange', alCambiarEstado)
})

onBeforeUnmount(() => widget.value?.removeEventListener('statechange', alCambiarEstado))

/** Pide un reto nuevo (cada solución es de un solo uso). */
function reiniciar() {
  payload.value = ''
  widget.value?.reset()
}

defineExpose({ reiniciar, verificar: () => widget.value?.verify() })
</script>

<template>
  <div class="min-h-[60px]">
    <altcha-widget
      v-if="cargado"
      ref="widget"
      :challenge="props.reto"
      auto="onfocus"
      language="es-es"
      name="altcha"
      class="altcha-tema block"
    />
  </div>
</template>

<style scoped>
/* Colores del tema (claro/oscuro) */
.altcha-tema {
  --altcha-max-width: 100%;
  --altcha-border-radius: var(--radius);
  --altcha-border-color: var(--border);
  --altcha-color-base: var(--card);
  --altcha-color-base-content: var(--foreground);
  --altcha-color-primary: var(--primary);
  --altcha-color-success: var(--success);
  --altcha-color-error: var(--destructive);
}
</style>
