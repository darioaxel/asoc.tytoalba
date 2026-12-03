<!-- pages/contacto.vue -->
<template>
  <div class="max-w-4xl mx-auto px-6 py-10 space-y-12">
    <!-- Header -->
    <header class="text-center space-y-4">
      <h1 class="text-4xl font-bold tracking-tight">Contacta con nosotros</h1>
      <p class="text-lg text-muted-foreground">
        ¿Tienes dudas? ¿Quieres hacerte socio? Escríbenos y te responderemos enseguida
      </p>
    </header>

    <!-- Grid de información y formulario -->
    <div class="grid lg:grid-cols-2 gap-8">
      
      <!-- Información de contacto -->
      <Card class="p-6 space-y-6">
        <div class="space-y-2">
          <h2 class="text-2xl font-semibold">Datos de contacto</h2>
          <p class="text-muted-foreground">Puedes contactar con nosotros por estos medios:</p>
        </div>

        <div class="space-y-4">
          <div class="flex items-center gap-3">
            <Icon name="lucide:mail" class="h-5 w-5 text-primary" />
            <div>
              <p class="font-medium">Correo electrónico</p>
              <a href="mailto:asoc.tytoalba@gmail.com" class="text-sm text-muted-foreground hover:text-primary">
                asoc.tytoalba[@]gmail.com
              </a>
            </div>
          </div>

          <div class="flex items-center gap-3">
            <Icon name="lucide:phone" class="h-5 w-5 text-primary" />
            <div>
              <p class="font-medium">Teléfono</p>
              <a href="tel:+34xxx111111" class="text-sm text-muted-foreground hover:text-primary">
                XXXXXXXX
              </a>
            </div>
          </div>

          <div class="flex items-start gap-3">
            <Icon name="lucide:map-pin" class="h-5 w-5 text-primary mt-0.5" />
            <div>
              <p class="font-medium">Dirección</p>
              <p class="text-sm text-muted-foreground">
                C/ San Cristobal, 13<br>
                13300 Valdepeñas<br>
                Ciudad Real – Spain
              </p>
            </div>
          </div>

          <div class="flex items-center gap-3">
            <Icon name="lucide:clock" class="h-5 w-5 text-primary" />
            <div>
              <p class="font-medium">Horario de atención</p>
              <p class="text-sm text-muted-foreground">
                Lunes a viernes: 17:00 - 21:00<br>
                Sábados: 10:00 - 14:00
              </p>
            </div>
          </div>
        </div>

        <!-- Redes sociales -->
        <div class="pt-4 border-t">
          <p class="font-medium mb-3">Síguenos en redes</p>
          <div class="flex gap-3">
            <Button size="icon" variant="outline" as-child>
              <a href="https://www.facebook.com/tytoalba" target="_blank" rel="noopener noreferrer">
                <Icon name="lucide:facebook" class="h-4 w-4" />
              </a>
            </Button>
            <Button size="icon" variant="outline" as-child>
              <a href="https://www.instagram.com/tytoalba" target="_blank" rel="noopener noreferrer">
                <Icon name="lucide:instagram" class="h-4 w-4" />
              </a>
            </Button>
          </div>
        </div>
      </Card>

      <!-- Formulario de contacto -->
      <Card class="p-6">
        <form @submit.prevent="onSubmit" class="relative space-y-6">
          <div class="space-y-2">
            <h2 class="text-2xl font-semibold">Formulario de contacto</h2>
            <p class="text-sm text-muted-foreground">Rellena el formulario y te responderemos lo antes posible</p>
          </div>

          <!-- Nombre -->
          <div class="space-y-2">
            <Label for="name">Nombre completo *</Label>
            <Input
              id="name"
              v-model="form.name"
              placeholder="Juan García"
              required
            />
            <span v-if="errors.name" class="text-sm text-destructive">{{ errors.name }}</span>
          </div>

          <!-- Email -->
          <div class="space-y-2">
            <Label for="email">Correo electrónico *</Label>
            <Input
              id="email"
              v-model="form.email"
              type="email"
              placeholder="juan@example.com"
              required
            />
            <span v-if="errors.email" class="text-sm text-destructive">{{ errors.email }}</span>
          </div>

          <!-- Teléfono -->
          <div class="space-y-2">
            <Label for="phone">Teléfono</Label>
            <Input
              id="phone"
              v-model="form.phone"
              type="tel"
              placeholder="600 123 456"
            />
          </div>

          <!-- Asunto -->
          <div class="space-y-2">
            <Label for="subject">Asunto *</Label>
            <Select v-model="form.subject" required>
              <SelectTrigger>
                <SelectValue placeholder="Selecciona un asunto" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="informacion">Información general</SelectItem>
                <SelectItem value="socio">Hacerme socio</SelectItem>
                <SelectItem value="instalaciones">Reserva de instalaciones</SelectItem>
                <SelectItem value="actividades">Actividades y eventos</SelectItem>
                <SelectItem value="otro">Otro</SelectItem>
              </SelectContent>
            </Select>
            <span v-if="errors.subject" class="text-sm text-destructive">{{ errors.subject }}</span>
          </div>

          <!-- Mensaje -->
          <div class="space-y-2">
            <Label for="message">Mensaje *</Label>
            <Textarea
              id="message"
              v-model="form.message"
              placeholder="Cuéntanos en qué podemos ayudarte..."
              class="min-h-[120px]"
              required
            />
            <span v-if="errors.message" class="text-sm text-destructive">{{ errors.message }}</span>
          </div>

          <!-- Honeypot: invisible para personas; los bots que rellenan todo lo completan -->
          <div class="absolute -left-[9999px] h-0 w-0 overflow-hidden" aria-hidden="true">
            <label for="web">No rellenes este campo</label>
            <input id="web" v-model="form.web" type="text" name="web" tabindex="-1" autocomplete="off" />
          </div>

          <!-- Verificación anti-bots -->
          <div class="space-y-2">
            <CampoAntibots ref="antibots" v-model="form.altcha" reto="/api/contacto/reto" />
            <span v-if="errors.altcha" class="text-sm text-destructive">{{ errors.altcha }}</span>
          </div>

          <!-- Botón enviar -->
          <Button type="submit" class="w-full" :disabled="isSubmitting">
            <Icon v-if="isSubmitting" name="lucide:loader-2" class="mr-2 h-4 w-4 animate-spin" />
            {{ isSubmitting ? 'Enviando...' : 'Enviar mensaje' }}
          </Button>

          <!-- Mensaje de éxito -->
          <Alert v-if="submitSuccess" variant="default">
            <Icon name="lucide:circle-check" class="h-4 w-4" />
            <AlertTitle>¡Mensaje enviado!</AlertTitle>
            <AlertDescription>
              Hemos recibido tu mensaje y te responderemos en breve.
            </AlertDescription>
          </Alert>

          <!-- Mensaje de error -->
          <Alert v-if="submitError" variant="destructive">
            <Icon name="lucide:circle-x" class="h-4 w-4" />
            <AlertTitle>Error al enviar</AlertTitle>
            <AlertDescription>
              {{ submitError }}
            </AlertDescription>
          </Alert>
        </form>
      </Card>
    </div>

    <!-- Mapa -->
    <Card class="mt-8">
      <CardHeader>
        <CardTitle>¿Dónde encontrarnos?</CardTitle>
        <CardDescription>Visítanos en nuestras instalaciones</CardDescription>
      </CardHeader>
      <CardContent>
        <div class="aspect-video rounded-lg overflow-hidden bg-muted">
          <iframe
            src="https://maps.google.com/maps?q=Calle+San+Cristobal,+13,+13300+Valdepeñas,+Ciudad+Real,+Spain&t=m&z=16&output=embed&iwloc=near"
            width="100%"
            height="100%"
            style="border:0;"
            allowfullscreen
            loading="lazy"
            referrerpolicy="no-referrer-when-downgrade"
            title="Ubicación Asociación Tyto Alba - C/ San Cristobal, 13, Valdepeñas"
          ></iframe>
        </div>
        <div class="mt-4 flex justify-center">
          <Button variant="link" as-child>
            <a href="https://maps.google.com/?q=Calle+San+Cristobal+13+Valdepeñas+Ciudad+Real" target="_blank" rel="noopener noreferrer">
              <Icon name="lucide:external-link" class="mr-2 h-4 w-4" />
              Ver mapa más grande
            </a>
          </Button>
        </div>
      </CardContent>
    </Card>
  </div>
</template>

<script setup lang="ts">
// Estado del formulario (web = honeypot, altcha = verificación anti-bots)
const form = reactive({
  name: '',
  email: '',
  phone: '',
  subject: '',
  message: '',
  web: '',
  altcha: '',
})

const errors = reactive<Record<string, string>>({})
const isSubmitting = ref(false)
const submitSuccess = ref(false)
const submitError = ref('')
const antibots = ref<{ reiniciar: () => void, verificar: () => void } | null>(null)

async function onSubmit() {
  for (const campo in errors) errors[campo] = ''
  submitError.value = ''
  submitSuccess.value = false

  // Misma validación que el servidor (shared/utils/esquemas.ts)
  const validacion = esquemaContacto.safeParse(form)
  if (!validacion.success) {
    for (const issue of validacion.error.issues) {
      const campo = String(issue.path[0] ?? '')
      if (campo && !errors[campo]) errors[campo] = issue.message
    }
    return
  }
  if (!form.altcha) {
    errors.altcha = 'Espera a que se complete la verificación (o márcala) y vuelve a enviar'
    antibots.value?.verificar()
    return
  }

  isSubmitting.value = true
  try {
    await $fetch('/api/contact', {
      method: 'POST',
      body: { ...validacion.data, web: form.web, altcha: form.altcha },
    })
    submitSuccess.value = true
    Object.assign(form, { name: '', email: '', phone: '', subject: '', message: '' })
  } catch (error) {
    const mensaje = (error as { data?: { message?: string } })?.data?.message
    submitError.value = mensaje || 'Ha ocurrido un error. Por favor, inténtalo de nuevo.'
  } finally {
    isSubmitting.value = false
    // Cada verificación vale para un solo envío
    antibots.value?.reiniciar()
  }
}

// SEO
useSeoMeta({
  title: 'Contacto',
  description: 'Ponte en contacto con la Asociación Tyto Alba. Formulario de contacto, teléfono, email y dirección.',
})
</script>