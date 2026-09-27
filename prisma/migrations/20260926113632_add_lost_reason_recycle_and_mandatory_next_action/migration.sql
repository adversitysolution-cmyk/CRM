-- CreateEnum
CREATE TYPE "LeadLostReason" AS ENUM ('BUDGET', 'TIMING', 'COMPETITOR', 'UNRESPONSIVE', 'NOT_QUALIFIED', 'OTHER');

-- AlterTable
ALTER TABLE "CallLog" ADD COLUMN     "noFollowUpReason" TEXT;

-- AlterTable
ALTER TABLE "Lead" ADD COLUMN     "lostReason" "LeadLostReason",
ADD COLUMN     "lostReasonNote" TEXT,
ADD COLUMN     "recycleAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Organization" ADD COLUMN     "recycleIntervalDays" INTEGER NOT NULL DEFAULT 30;

-- CreateIndex
CREATE INDEX "Lead_organizationId_recycleAt_idx" ON "Lead"("organizationId", "recycleAt");
