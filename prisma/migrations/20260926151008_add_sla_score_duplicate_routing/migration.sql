-- AlterTable
ALTER TABLE "Lead" ADD COLUMN     "possibleDuplicateOfId" TEXT,
ADD COLUMN     "slaBreachedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "LeadSource" ADD COLUMN     "defaultAssigneeId" TEXT;

-- AlterTable
ALTER TABLE "PipelineStage" ADD COLUMN     "slaHours" INTEGER;

-- CreateIndex
CREATE INDEX "Lead_organizationId_slaBreachedAt_idx" ON "Lead"("organizationId", "slaBreachedAt");

-- CreateIndex
CREATE INDEX "Lead_organizationId_phone_idx" ON "Lead"("organizationId", "phone");

-- AddForeignKey
ALTER TABLE "LeadSource" ADD CONSTRAINT "LeadSource_defaultAssigneeId_fkey" FOREIGN KEY ("defaultAssigneeId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_possibleDuplicateOfId_fkey" FOREIGN KEY ("possibleDuplicateOfId") REFERENCES "Lead"("id") ON DELETE SET NULL ON UPDATE CASCADE;
