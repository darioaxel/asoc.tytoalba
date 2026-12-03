// app/middleware/role.global.ts
// Control de acceso centralizado (se ejecuta en todas las navegaciones):
//   1. Todo /socios/** exige sesión, salvo las páginas públicas del área de socios.
//   2. Las páginas con `definePageMeta({ roles: [...] })` exigen uno de esos roles.
// El servidor vuelve a comprobar permisos en cada endpoint: esto es solo la UX.

const PAGINAS_PUBLICAS_SOCIOS = new Set([
  '/socios/login',
  '/socios/signup',
  '/socios/solicitud',
  '/socios/landing',
])

export default defineNuxtRouteMiddleware(async (to) => {
  const { user, loggedIn, fetch } = useUserSession()

  const zonaPrivada = to.path.startsWith('/socios') && !PAGINAS_PUBLICAS_SOCIOS.has(to.path)
  const rolesPermitidos = to.meta.roles as string[] | undefined
  const requiereRol = !!rolesPermitidos?.length

  if (!zonaPrivada && !requiereRol) return

  // En modo SPA la sesión puede no estar cargada todavía
  if (!loggedIn.value) await fetch()

  if (!loggedIn.value) {
    return navigateTo({ path: '/socios/login', query: { redirect: to.fullPath } })
  }

  if (requiereRol && !rolesPermitidos!.includes(user.value?.role || '')) {
    return navigateTo('/forbidden')
  }
})
