// server/utils/db.ts
// Cliente Prisma único para toda la app (auto-importado por Nitro como `prisma`).
// DB_ADAPTER=pg  → PostgreSQL nativo (producción con shared-postgres, Docker)
// DB_ADAPTER=neon (por defecto) → Neon serverless (desarrollo)

import { PrismaClient } from '../../prisma/generated/client'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaNeon } from '@prisma/adapter-neon'
import { Pool } from 'pg'

function crearCliente(): PrismaClient {
  const connectionString = process.env.DATABASE_URL
  if ((process.env.DB_ADAPTER || 'neon') === 'pg') {
    const pool = new Pool({ connectionString })
    return new PrismaClient({ adapter: new PrismaPg(pool) })
  }
  return new PrismaClient({ adapter: new PrismaNeon({ connectionString }) })
}

// En desarrollo el HMR recarga módulos: reutilizamos el cliente para no abrir pools nuevos
const globalParaPrisma = globalThis as unknown as { __prisma?: PrismaClient }

export const prisma: PrismaClient = globalParaPrisma.__prisma ?? crearCliente()

if (process.env.NODE_ENV !== 'production') globalParaPrisma.__prisma = prisma
