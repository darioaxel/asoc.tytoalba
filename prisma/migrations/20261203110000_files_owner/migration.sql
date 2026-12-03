-- Propietario de cada archivo subido (para controlar el acceso a justificantes)

-- AlterTable
ALTER TABLE "files" ADD COLUMN     "ownerId" TEXT;

-- CreateIndex
CREATE INDEX "files_ownerId_idx" ON "files"("ownerId");

-- AddForeignKey
ALTER TABLE "files" ADD CONSTRAINT "files_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
