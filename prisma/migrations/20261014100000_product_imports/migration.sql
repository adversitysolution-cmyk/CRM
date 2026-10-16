-- Record of each product and stock import. Additive only.

-- CreateEnum
CREATE TYPE "ProductImportStatus" AS ENUM ('RUNNING', 'DONE');

-- CreateTable
CREATE TABLE "ProductImport" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "matchBy" TEXT NOT NULL,
    "stockMode" TEXT NOT NULL,
    "status" "ProductImportStatus" NOT NULL DEFAULT 'RUNNING',
    "totalRows" INTEGER NOT NULL,
    "productsCreated" INTEGER NOT NULL DEFAULT 0,
    "versionsCreated" INTEGER NOT NULL DEFAULT 0,
    "versionsUpdated" INTEGER NOT NULL DEFAULT 0,
    "stockChanges" INTEGER NOT NULL DEFAULT 0,
    "skippedCount" INTEGER NOT NULL DEFAULT 0,
    "invalidCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "ProductImport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ProductImport_organizationId_createdAt_idx" ON "ProductImport"("organizationId", "createdAt" DESC);

-- AddForeignKey
ALTER TABLE "ProductImport" ADD CONSTRAINT "ProductImport_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
