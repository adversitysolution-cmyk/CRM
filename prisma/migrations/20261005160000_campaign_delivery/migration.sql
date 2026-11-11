ALTER TABLE "CampaignRecipient"
  ADD COLUMN "attempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "claimedAt" TIMESTAMP(3),
  ADD COLUMN "lastError" TEXT;

CREATE INDEX "CampaignRecipient_status_claimedAt_idx" ON "CampaignRecipient"("status", "claimedAt");
