-- AlterTable
ALTER TABLE "Lead" ADD COLUMN     "reconnectAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Organization" ADD COLUMN     "reconnectIntervalDays" INTEGER NOT NULL DEFAULT 90;

-- CreateIndex
CREATE INDEX "Lead_organizationId_reconnectAt_idx" ON "Lead"("organizationId", "reconnectAt");
