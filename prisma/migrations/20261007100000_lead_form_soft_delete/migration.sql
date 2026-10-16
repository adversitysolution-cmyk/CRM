ALTER TABLE "LeadForm" ADD COLUMN "deletedAt" TIMESTAMP(3);

CREATE INDEX "LeadForm_organizationId_deletedAt_updatedAt_idx"
  ON "LeadForm"("organizationId", "deletedAt", "updatedAt" DESC);
