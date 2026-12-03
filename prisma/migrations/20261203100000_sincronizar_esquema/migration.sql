-- Sincroniza el historial de migraciones con el esquema real.
-- Estos cambios se hicieron en el esquema (y en producción) sin crear migración.
-- En producción esta migración se marca como aplicada (baseline), no se ejecuta.

-- AlterEnum
ALTER TYPE "TaskType" ADD VALUE 'VERIFICAR_NUEVO_SOCIO';

-- Un mismo justificante puede usarse en varios recibos/pagos
DROP INDEX "payments_receiptFileId_key";
DROP INDEX "receipt_files_fileId_key";

-- CreateIndex
CREATE INDEX "receipt_files_fileId_idx" ON "receipt_files"("fileId");

-- CreateIndex
CREATE INDEX "receipt_files_receiptId_idx" ON "receipt_files"("receiptId");
