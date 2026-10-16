-- AlterTable
ALTER TABLE "CampaignSender" ADD COLUMN     "verificationCodeHash" TEXT,
ADD COLUMN     "verificationExpiresAt" TIMESTAMP(3),
ADD COLUMN     "verificationRequestedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "CampaignEmail" ADD COLUMN     "audience" JSONB NOT NULL DEFAULT '{}';

