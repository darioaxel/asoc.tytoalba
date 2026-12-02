#!/bin/bash

# =============================================================================
# SCRIPT DE DEPLOY PARA GITHUB ACTIONS - Asociación Tyto Alba
# =============================================================================
# Ubicación en servidor: /apps/tytoalba/deploy-github.sh
#
# La imagen se construye en GitHub Actions y se publica en GHCR. Este script
# NO compila nada: hace pull de la imagen, backup de BD, migraciones y
# reemplaza el contenedor.
#
# Variables que pasa el workflow:
#   IMAGE       ghcr.io/<owner>/<repo>:<sha>   (obligatoria)
#   DEPLOY_SHA  commit que se ha compilado      (opcional)
#   GHCR_USER / GHCR_TOKEN  credenciales temporales para el pull (opcional)
#
# Uso manual (rollback a una imagen anterior):
#   IMAGE=ghcr.io/<owner>/<repo>:<sha> ./deploy-github.sh
# =============================================================================

set -euo pipefail

APP_DIR="/apps/tytoalba"
DB_BACKUP_DIR="/apps/backups/tytoalba/db"
LOCAL_TAG="tytoalba-app:actual"
KEEP_IMAGES=3

# Colores
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'

log_info()    { echo -e "${BLUE}[INFO]${NC} $1"; }
log_success() { echo -e "${GREEN}[OK]${NC} $1"; }
log_warning() { echo -e "${YELLOW}[WARN]${NC} $1"; }
log_error()   { echo -e "${RED}[ERROR]${NC} $1"; }

echo ""
echo "╔══════════════════════════════════════════════════════════════════╗"
echo "║         DEPLOY AUTOMÁTICO - Asociación Tyto Alba                 ║"
echo "╚══════════════════════════════════════════════════════════════════╝"
echo ""

if [ -z "${IMAGE:-}" ]; then
    log_error "Falta la variable IMAGE (ej. ghcr.io/darioaxel/asoc.tytoalba:<sha>)"
    exit 1
fi
IMAGE_REPO="${IMAGE%:*}"

cd "$APP_DIR"
log_info "Directorio de trabajo: $(pwd)"

if [ ! -f ".env" ]; then
    log_error "No se encontró $APP_DIR/.env"
    exit 1
fi

# =============================================================================
# DESCARGAR IMAGEN (antes de tocar nada: si falla, la web sigue igual)
# =============================================================================

if [ -n "${GHCR_TOKEN:-}" ]; then
    log_info "Login temporal en ghcr.io..."
    echo "$GHCR_TOKEN" | docker login ghcr.io -u "${GHCR_USER:-github}" --password-stdin >/dev/null
fi

log_info "Descargando imagen: $IMAGE"
PULL_OK=0
docker pull "$IMAGE" && PULL_OK=1
[ -n "${GHCR_TOKEN:-}" ] && docker logout ghcr.io >/dev/null 2>&1 || true
if [ "$PULL_OK" -ne 1 ]; then
    log_error "No se pudo descargar la imagen"
    exit 1
fi
log_success "Imagen descargada"

# =============================================================================
# ACTUALIZAR CÓDIGO (docker-compose.yml y este script viven en el repo)
# =============================================================================

log_info "Actualizando código desde GitHub..."
git fetch origin
if [ -n "${DEPLOY_SHA:-}" ]; then
    TARGET="$DEPLOY_SHA"
elif git show-ref --verify --quiet refs/remotes/origin/main; then
    TARGET="origin/main"
else
    TARGET="origin/master"
fi
git reset --hard "$TARGET"
log_success "Código actualizado a: $(git rev-parse --short HEAD)"

# =============================================================================
# BACKUP DE BASE DE DATOS (shared-postgres)
# =============================================================================

# Leer credenciales de BD del .env sin ejecutarlo
env_val() { grep -E "^$1=" .env | tail -1 | cut -d= -f2- | sed -e 's/^["'\'']//' -e 's/["'\'']$//'; }
DB_USER="$(env_val DB_USER)";     DB_USER="${DB_USER:-tytoalba_app}"
DB_NAME="$(env_val DB_NAME)";     DB_NAME="${DB_NAME:-tytoalba}"
DB_PASSWORD="$(env_val DB_PASSWORD)"

log_info "Creando backup de base de datos ($DB_NAME)..."
mkdir -p "$DB_BACKUP_DIR"
if [ ! -w "$DB_BACKUP_DIR" ]; then
    log_error "Sin permiso de escritura en $DB_BACKUP_DIR (sudo chown -R $(whoami) $DB_BACKUP_DIR)"
    exit 1
fi

DB_BACKUP_FILE="$DB_BACKUP_DIR/tytoalba-db-$(date +%Y%m%d-%H%M%S).sql.gz"
if docker exec -e PGPASSWORD="$DB_PASSWORD" shared-postgres \
        pg_dump -h localhost -U "$DB_USER" -d "$DB_NAME" | gzip > "$DB_BACKUP_FILE" \
   && [ "$(gzip -dc "$DB_BACKUP_FILE" | head -c 1 | wc -c)" -gt 0 ]; then
    log_success "Backup creado: $DB_BACKUP_FILE"
else
    rm -f "$DB_BACKUP_FILE"
    log_error "Falló el backup de la BD: se aborta el deploy antes de migrar"
    exit 1
fi

# Mantener solo los últimos 7 backups
ls -t "$DB_BACKUP_DIR"/tytoalba-db-*.sql.gz 2>/dev/null | tail -n +8 | xargs -r rm -f

# =============================================================================
# MIGRACIONES (con la imagen nueva, antes de cambiar el contenedor)
# =============================================================================

docker tag "$IMAGE" "$LOCAL_TAG"

log_info "Ejecutando migraciones de Prisma..."
if docker compose run --rm --no-deps -w /opt/migrator app \
        ./node_modules/.bin/prisma migrate deploy; then
    log_success "Migraciones aplicadas"
else
    log_error "Fallaron las migraciones. El contenedor actual sigue en marcha."
    log_info "Backup previo: $DB_BACKUP_FILE"
    exit 1
fi

# =============================================================================
# REEMPLAZAR CONTENEDOR
# =============================================================================

log_info "Reemplazando contenedor y esperando a que esté healthy..."
if docker compose up -d --wait --wait-timeout 180 app; then
    log_success "tytoalba-app en marcha y healthy"
else
    log_error "El contenedor no llegó a estado healthy"
    docker compose ps
    docker logs tytoalba-app --tail 40 || true
    exit 1
fi

# =============================================================================
# LIMPIEZA: conservar solo las últimas imágenes (para rollback)
# =============================================================================

log_info "Limpiando imágenes antiguas (se conservan $KEEP_IMAGES)..."
docker images "$IMAGE_REPO" --format '{{.Repository}}:{{.Tag}}' \
    | tail -n +$((KEEP_IMAGES + 1)) | xargs -r docker rmi >/dev/null 2>&1 || true
docker image prune -f >/dev/null

# =============================================================================
# RESUMEN
# =============================================================================

echo ""
echo "╔══════════════════════════════════════════════════════════════════╗"
echo "║                 DEPLOY COMPLETADO ✅                             ║"
echo "╚══════════════════════════════════════════════════════════════════╝"
echo ""
echo "📅 Fecha: $(date)"
echo "🔀 Commit: $(git rev-parse --short HEAD)"
echo "🐋 Imagen: $IMAGE"
echo "👤 Usuario: $(whoami)"
echo ""
docker ps --filter name=tytoalba --format 'table {{.Names}}\t{{.Status}}' || true
echo ""
echo "🌐 https://www.tytoalba.org"
echo ""
echo "📋 Comandos útiles:"
echo " • Logs:        docker logs -f tytoalba-app"
echo " • BD:          docker exec -it shared-postgres psql -U $DB_USER -d $DB_NAME"
echo " • Migraciones: docker compose run --rm --no-deps -w /opt/migrator app ./node_modules/.bin/prisma migrate deploy"
echo " • Rollback:    IMAGE=$IMAGE_REPO:<sha-anterior> ./deploy-github.sh"
echo " • Imágenes:    docker images $IMAGE_REPO"
echo ""
