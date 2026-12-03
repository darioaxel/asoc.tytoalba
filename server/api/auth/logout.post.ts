// server/api/auth/logout.post.ts
// Cierra la sesión. La redirección la decide el cliente.
export default defineEventHandler(async (event) => {
  await clearUserSession(event)
  return { ok: true }
})
