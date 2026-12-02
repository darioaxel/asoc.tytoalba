# =============================================================================
# Dockerfile - Asociación Tyto Alba
# Multi-stage build para Nuxt.js + Node.js
#
# La imagen se construye en GitHub Actions y se publica en GHCR
# (ver .github/workflows/deploy-hetzner.yml). El servidor solo hace pull.
# =============================================================================

# -----------------------------------------------------------------------------
# Stage 1: Builder
# -----------------------------------------------------------------------------
FROM node:22-slim AS builder

RUN corepack enable && corepack prepare pnpm@10.12.1 --activate

WORKDIR /app

# Copiar archivos de dependencias
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY prisma.config.ts ./
COPY prisma ./prisma/

# Instalar dependencias (sin frozen-lockfile para regenerar sin better-sqlite3)
RUN pnpm install --no-frozen-lockfile

# Copiar todo el código fuente
COPY . .

# Variables de entorno para build
ENV NODE_ENV=production
ENV NUXT_TELEMETRY_DISABLED=1

# Generar cliente Prisma
RUN pnpm prisma generate

# Memoria para el build de Nuxt. En GitHub Actions se pasa un valor mayor
# con --build-arg BUILD_MEMORY_MB=...; 3072 es el valor seguro para el servidor.
ARG BUILD_MEMORY_MB=3072
RUN NODE_OPTIONS="--max-old-space-size=${BUILD_MEMORY_MB}" pnpm build

# -----------------------------------------------------------------------------
# Stage 2: Prisma CLI para migraciones
# Instalación aislada (npm) del CLI de Prisma: la imagen final no incluye
# node_modules completos y sin esto `prisma migrate deploy` no funciona.
# -----------------------------------------------------------------------------
FROM node:22-slim AS migrator

WORKDIR /migrator
RUN npm init -y >/dev/null \
    && npm install --no-audit --no-fund prisma@7.3.0 dotenv@17

# -----------------------------------------------------------------------------
# Stage 3: Production
# -----------------------------------------------------------------------------
FROM node:22-slim AS production

# Instalar herramientas necesarias (openssl lo necesita el motor de Prisma)
RUN apt-get update && apt-get install -y --no-install-recommends dumb-init wget openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# Crear usuario no-root con directorio home
RUN groupadd -g 1001 nodejs && \
    useradd -m -u 1001 -g nodejs nuxt && \
    mkdir -p /home/nuxt/.npm && \
    chown -R nuxt:nodejs /home/nuxt

WORKDIR /app

# Copiar archivos necesarios desde builder
COPY --from=builder --chown=nuxt:nodejs /app/.output ./.output
COPY --from=builder --chown=nuxt:nodejs /app/prisma ./prisma
COPY --from=builder --chown=nuxt:nodejs /app/prisma.config.ts ./prisma.config.ts
COPY --from=builder --chown=nuxt:nodejs /app/node_modules/.pnpm/@prisma+client@7.3.0* ./node_modules/.pnpm/
COPY --from=builder --chown=nuxt:nodejs /app/node_modules/@prisma ./node_modules/@prisma
COPY --from=builder --chown=nuxt:nodejs /app/package.json ./

# Migraciones: CLI de Prisma + esquema + migraciones en /opt/migrator
# Uso: docker compose run --rm --no-deps -w /opt/migrator app ./node_modules/.bin/prisma migrate deploy
COPY --from=migrator --chown=nuxt:nodejs /migrator/node_modules /opt/migrator/node_modules
COPY --from=builder --chown=nuxt:nodejs /app/prisma /opt/migrator/prisma
COPY --from=builder --chown=nuxt:nodejs /app/prisma.config.ts /opt/migrator/prisma.config.ts

# Crear directorio para uploads
RUN mkdir -p /app/uploads && chown -R nuxt:nodejs /app/uploads

# Cambiar a usuario no-root
USER nuxt

# Exponer puerto
EXPOSE 3000

# Health check - verifica que la app y la base de datos estén funcionando
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD wget --no-verbose --tries=1 --spider --header="Accept: application/json" http://localhost:3000/api/health || exit 1

# Usar dumb-init para manejar señales correctamente
ENTRYPOINT ["dumb-init", "--"]

# Comando por defecto
CMD ["node", ".output/server/index.mjs"]
