CREATE TABLE "CampaignSuppression" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "emailNormalized" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CampaignSuppression_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "CampaignSuppression_organizationId_emailNormalized_key"
  ON "CampaignSuppression"("organizationId", "emailNormalized");
ALTER TABLE "CampaignSuppression" ADD CONSTRAINT "CampaignSuppression_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
