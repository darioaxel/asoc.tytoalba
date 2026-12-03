// Tests con Vitest (entorno Node, sin arrancar Nuxt).
//   tests/unit/        → lógica pura, sin BD
//   tests/integracion/ → contra PostgreSQL real; se saltan si no hay DATABASE_URL
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    alias: {
      '#shared': fileURLToPath(new URL('./shared', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // La integración comparte BD: ejecutar los ficheros en serie
    fileParallelism: false,
    testTimeout: 30_000,
  },
})
