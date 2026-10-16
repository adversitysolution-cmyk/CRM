-- File import of customers, with a record of each run so it can be undone. Additive only.

-- AlterEnum
ALTER TYPE "SourceType" ADD VALUE 'IMPORT';

-- CreateEnum
CREATE TYPE "LeadImportStatus" AS ENUM ('RUNNING', 'DONE', 'UNDONE');

-- AlterTable
ALTER TABLE "Lead" ADD COLUMN "importId" TEXT;

-- CreateTable
CREATE TABLE "LeadImport" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "status" "LeadImportStatus" NOT NULL DEFAULT 'RUNNING',
    "totalRows" INTEGER NOT NULL,
    "createdCount" INTEGER NOT NULL DEFAULT 0,
    "skippedCount" INTEGER NOT NULL DEFAULT 0,
    "invalidCount" INTEGER NOT NULL DEFAULT 0,
    "removedCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "undoneAt" TIMESTAMP(3),

    CONSTRAINT "LeadImport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LeadImport_organizationId_createdAt_idx" ON "LeadImport"("organizationId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "Lead_importId_idx" ON "Lead"("importId");

-- AddForeignKey
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_importId_fkey" FOREIGN KEY ("importId") REFERENCES "LeadImport"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeadImport" ADD CONSTRAINT "LeadImport_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
