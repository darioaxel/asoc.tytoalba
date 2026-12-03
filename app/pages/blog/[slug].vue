<!-- pages/blog/[slug].vue -->
<template>
  <div class="max-w-4xl mx-auto px-6 py-10">
    <!-- Loading -->
    <div v-if="pending" class="space-y-8">
      <BlogPostSkeleton />
    </div>

    <!-- Post -->
    <article v-else-if="post" class="space-y-8">
      <!-- Header -->
      <header class="space-y-4">
        <div class="flex flex-wrap gap-2">
          <Badge v-for="tag in post.tags" :key="tag.slug" variant="secondary">
            {{ tag.name }}
          </Badge>
        </div>
        
        <h1 class="text-4xl font-bold tracking-tight">
          {{ post.title }}
        </h1>
        
        <p class="text-xl text-muted-foreground">
          {{ post.excerpt }}
        </p>

        <!-- Meta -->
        <div class="flex items-center gap-4 text-sm text-muted-foreground flex-wrap">
          <div class="flex items-center gap-2">
            <Avatar class="h-8 w-8">
              <AvatarImage :src="post.author.picture ?? ''" :alt="`${post.author.firstName} ${post.author.lastName}`" />
              <AvatarFallback>{{ post.author.firstName.charAt(0) }}{{ post.author.lastName.charAt(0) }}</AvatarFallback>
            </Avatar>
            <span>{{ post.author.firstName }} {{ post.author.lastName }}</span>
          </div>
          <time :datetime="post.publishedAt">
            {{ formatDate(post.publishedAt) }}
          </time>
          
          <!-- Botón Modificar (solo para autor o admin) -->
          <Button
            v-if="canEdit"
            variant="outline"
            size="sm"
            as-child
          >
            <NuxtLink :to="`/socios/posts/${post.id}/editar`">
              <Icon name="lucide:pencil" class="h-4 w-4 mr-2" />
              Modificar
            </NuxtLink>
          </Button>
          
          <Button
            variant="ghost"
            size="sm"
            @click="sharePost"
          >
            <Icon name="lucide:share-2" class="h-4 w-4 mr-2" />
            Compartir
          </Button>
        </div>
      </header>

      <!-- Cover -->
      <div v-if="post.cover" class="rounded-lg overflow-hidden">
        <img
          :src="post.cover"
          :alt="post.title"
          class="w-full h-auto"
        />
      </div>

      <!-- Content -->
      <div class="prose prose-lg dark:prose-invert max-w-none content-markdown" v-html="renderedContent" />

      <!-- Divider -->
      <Separator />

      <!-- Author card -->
      <Card>
        <CardHeader>
          <div class="flex items-center gap-4">
            <Avatar class="h-12 w-12">
              <AvatarImage :src="post.author.picture ?? ''" :alt="`${post.author.firstName} ${post.author.lastName}`" />
              <AvatarFallback>{{ post.author.firstName.charAt(0) }}{{ post.author.lastName.charAt(0) }}</AvatarFallback>
            </Avatar>
            <div>
              <CardTitle>{{ post.author.firstName }} {{ post.author.lastName }}</CardTitle>
              <CardDescription>Autor del artículo</CardDescription>
            </div>
          </div>
        </CardHeader>
      </Card>
    </article>

    <!-- 404 -->
    <div v-else class="text-center py-12">
      <h1 class="text-2xl font-bold mb-4">Post no encontrado</h1>
      <p class="text-muted-foreground mb-6">
        El artículo que buscas no existe o no está disponible.
      </p>
      <Button @click="navigateTo('/blog')">
        Volver al blog
      </Button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useAppUserSession } from '@/composables/useAppUserSession'

// Obtener slug
const route = useRoute()
const slug = route.params.slug as string

// Fetch post
interface PostDetalle {
  id: number
  title: string
  excerpt: string
  publishedAt: string
  authorId?: string
  cover?: string
  contentHtml: string
  tags: { id: number, name: string, slug: string }[]
  author: { id: string, firstName: string, lastName: string, picture?: string }
}

const { data: post, pending, error } = await useFetch<PostDetalle>(`/api/posts/${slug}`)

// Sesión del usuario
const { session } = useAppUserSession()

// Verificar si el usuario puede editar el post
const canEdit = computed(() => {
  if (!session.value?.user || !post.value) return false
  
  const userId = session.value.user.id
  const userRole = session.value.user.role
  const authorId = post.value.authorId || post.value.author?.id
  
  // Admin o root pueden editar cualquier post
  if (userRole === 'ADMIN' || userRole === 'ROOT') return true
  
  // El autor puede editar su propio post
  if (authorId && userId === authorId) return true
  
  return false
})

// Contenido ya convertido y saneado en el servidor (/api/posts/[slug])
const renderedContent = computed(() => post.value?.contentHtml ?? '')

// SEO
useSeoMeta({
  title: () => post.value?.title || 'Blog',
  description: () => post.value?.excerpt || 'Blog de la Asociación Tyto Alba',
  ogType: 'article',
  ogImage: () => post.value?.cover,
  articlePublishedTime: () => post.value?.publishedAt,
})

useSchemaOrg([
  defineArticle({
    headline: () => post.value?.title,
    description: () => post.value?.excerpt,
    image: () => post.value?.cover,
    datePublished: () => post.value?.publishedAt,
    author: () => post.value?.author
      ? { name: `${post.value.author.firstName} ${post.value.author.lastName}` }
      : undefined,
  }),
])



// Métodos
function formatDate(date: string) {
  return new Date(date).toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

function sharePost() {
  if (!post.value) return
  
  navigator.share?.({
    title: post.value.title,
    text: post.value.excerpt,
    url: window.location.href,
  }) ?? alert(`Compartir: ${post.value.title}`)
}

// Redirect 404
if (error.value?.statusCode === 404) {
  throw createError({
    statusCode: 404,
    statusMessage: 'Post no encontrado',
  })
}
</script>

<style>
/* Estilos globales para el contenido markdown (v-html no funciona bien con scoped) */
.content-markdown img {
  max-width: 100% !important;
  height: auto !important;
  border-radius: 0.5rem !important;
  margin: 1.5rem auto !important;
  display: block !important;
  box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1) !important;
}

.content-markdown h1 {
  font-size: 1.875rem;
  font-weight: 700;
  margin-top: 2rem;
  margin-bottom: 1rem;
}

.content-markdown h2 {
  font-size: 1.5rem;
  font-weight: 600;
  margin-top: 2rem;
  margin-bottom: 1rem;
  color: hsl(var(--primary));
}

.content-markdown h3 {
  font-size: 1.25rem;
  font-weight: 600;
  margin-top: 1.5rem;
  margin-bottom: 0.75rem;
}

.content-markdown p {
  margin-bottom: 1rem;
  line-height: 1.75;
}

.content-markdown ul {
  list-style: none;
  padding-left: 1.5rem;
  margin-bottom: 1rem;
}

.content-markdown li {
  position: relative;
  padding-left: 1rem;
  margin-bottom: 0.5rem;
}

.content-markdown li::before {
  content: '✓';
  position: absolute;
  left: -1rem;
  color: hsl(var(--primary));
  font-weight: bold;
}

.content-markdown hr {
  border: none;
  border-top: 1px solid hsl(var(--border));
  margin: 2rem 0;
}

.content-markdown a {
  color: hsl(var(--primary));
  text-decoration: underline;
}

.content-markdown a:hover {
  text-decoration: none;
}
</style>