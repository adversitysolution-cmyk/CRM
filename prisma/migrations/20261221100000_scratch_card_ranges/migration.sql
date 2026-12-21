-- CreateEnum
CREATE TYPE "ScratchCampaignTheme" AS ENUM ('CLASSIC', 'CHRISTMAS');

-- AlterTable
ALTER TABLE "ScratchCardCampaign" ADD COLUMN     "discountMax" DECIMAL(12,2),
ADD COLUMN     "discountMin" DECIMAL(12,2),
ADD COLUMN     "theme" "ScratchCampaignTheme" NOT NULL DEFAULT 'CLASSIC';

-- AlterTable
ALTER TABLE "ScratchCard" ADD COLUMN     "prizeValue" DECIMAL(12,2);


-- Cards issued before ranges existed keep the campaign's single value.
UPDATE "ScratchCard" c SET "prizeValue" = camp."discountValue" FROM "ScratchCardCampaign" camp WHERE camp."id" = c."campaignId" AND c."prizeValue" IS NULL;
