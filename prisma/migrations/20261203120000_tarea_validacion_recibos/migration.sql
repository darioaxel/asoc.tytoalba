-- Una tarea de validación puede agrupar varios recibos (un envío de pago)

-- AlterTable
ALTER TABLE "receipts" ADD COLUMN     "validationTaskId" TEXT;

-- CreateIndex
CREATE INDEX "receipts_validationTaskId_idx" ON "receipts"("validationTaskId");

-- AddForeignKey
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_validationTaskId_fkey" FOREIGN KEY ("validationTaskId") REFERENCES "tasks"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- -----------------------------------------------------------------------------
-- Corrección de datos (bug: ReceiptStatus.UNDER_REVIEW no existe en el enum)
-- Al enviar un justificante, el recibo debía pasar a "en trámite", pero el
-- estado no se guardaba y se quedaba en PENDING con el pago ya registrado.
-- -----------------------------------------------------------------------------

-- 1. Recibos con justificante de transferencia enviado y sin validar → en trámite
UPDATE "receipts" r
SET "status" = 'IN_PROCESS'
WHERE r."status" = 'PENDING'
  AND r."deletedAt" IS NULL
  AND EXISTS (
    SELECT 1 FROM "payments" p
    WHERE p."receiptId" = r."id"
      AND p."method" = 'TRANSFERENCIA'
      AND p."registeredById" IS NULL
  );

-- 2. Enlazar esos recibos con su tarea de validación (formato antiguo 1:1)
UPDATE "receipts" r
SET "validationTaskId" = t."id"
FROM "tasks" t
WHERE t."receiptId" = r."id"
  AND r."status" = 'IN_PROCESS';

-- 3. Reabrir las tareas que se marcaron como resueltas sin validar el pago
--    (el botón "Validar pago" de la tarea solo cerraba la tarea)
UPDATE "tasks" t
SET "status" = 'CREADA',
    "resolvedAt" = NULL,
    "longDesc" = COALESCE(t."longDesc", '') || E'\n\n⚠️ Reabierta automáticamente: se marcó como resuelta pero el pago no llegó a validarse. Valídalo desde Tesorería.'
FROM "receipts" r
WHERE t."receiptId" = r."id"
  AND r."status" = 'IN_PROCESS'
  AND t."status" = 'RESUELTA';
