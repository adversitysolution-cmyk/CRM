-- L9: nurture plans and inactive leads. Additive.

-- AlterTable
ALTER TABLE "Organization" ADD COLUMN "dormantAfterDays" INTEGER NOT NULL DEFAULT 90;

-- AlterTable
ALTER TABLE "Lead" ADD COLUMN "dormantAt" TIMESTAMP(3), ADD COLUMN "wokeAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Journey" ADD COLUMN "planPurpose" TEXT NOT NULL DEFAULT 'FOLLOW_UP';

-- CreateIndex
CREATE INDEX "Lead_organizationId_dormantAt_idx" ON "Lead"("organizationId", "dormantAt");
