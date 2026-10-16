-- DropIndex
DROP INDEX "JourneyMessage_enrollmentId_nodeId_idx";

-- AlterTable
ALTER TABLE "Lead" ADD COLUMN     "needsFollowUpAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "Lead_organizationId_needsFollowUpAt_idx" ON "Lead"("organizationId", "needsFollowUpAt");

-- CreateIndex
CREATE UNIQUE INDEX "JourneyMessage_enrollmentId_nodeId_key" ON "JourneyMessage"("enrollmentId", "nodeId");

