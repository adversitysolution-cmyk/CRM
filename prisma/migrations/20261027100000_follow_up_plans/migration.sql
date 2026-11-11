-- L7: a journey can be a follow-up plan that new leads are given by rule. Additive.

-- AlterTable
ALTER TABLE "Journey"
  ADD COLUMN "isPlan" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "planKey" TEXT,
  ADD COLUMN "planPriority" INTEGER NOT NULL DEFAULT 100,
  ADD COLUMN "planMatch" JSONB NOT NULL DEFAULT '{}';

-- CreateIndex
CREATE INDEX "Journey_organizationId_isPlan_status_planPriority_idx" ON "Journey"("organizationId", "isPlan", "status", "planPriority");
