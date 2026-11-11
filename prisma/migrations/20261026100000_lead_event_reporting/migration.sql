-- L6: lead events carry who they are about and how long a customer waited, so reports can use them. Additive.

-- AlterTable
ALTER TABLE "LeadEvent" ADD COLUMN "ownerId" TEXT, ADD COLUMN "minutes" INTEGER;

-- CreateIndex
CREATE INDEX "LeadEvent_organizationId_ownerId_createdAt_idx" ON "LeadEvent"("organizationId", "ownerId", "createdAt" DESC);
