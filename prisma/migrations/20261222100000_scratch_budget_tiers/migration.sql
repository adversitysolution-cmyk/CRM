-- AlterTable
ALTER TABLE "ScratchCardCampaign" ADD COLUMN     "productId" TEXT;

-- AlterTable
ALTER TABLE "ScratchCard" ADD COLUMN     "budget" DECIMAL(12,2),
ADD COLUMN     "issuedById" TEXT,
ADD COLUMN     "tierId" TEXT;

-- CreateTable
CREATE TABLE "ScratchCardTier" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "budgetMin" DECIMAL(12,2) NOT NULL,
    "budgetMax" DECIMAL(12,2) NOT NULL,
    "discountMin" DECIMAL(12,2) NOT NULL,
    "discountMax" DECIMAL(12,2) NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ScratchCardTier_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ScratchCardTier_campaignId_position_idx" ON "ScratchCardTier"("campaignId", "position");

-- CreateIndex
CREATE INDEX "ScratchCardCampaign_productId_idx" ON "ScratchCardCampaign"("productId");

-- AddForeignKey
ALTER TABLE "ScratchCardCampaign" ADD CONSTRAINT "ScratchCardCampaign_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScratchCardTier" ADD CONSTRAINT "ScratchCardTier_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScratchCardTier" ADD CONSTRAINT "ScratchCardTier_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "ScratchCardCampaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScratchCard" ADD CONSTRAINT "ScratchCard_tierId_fkey" FOREIGN KEY ("tierId") REFERENCES "ScratchCardTier"("id") ON DELETE SET NULL ON UPDATE CASCADE;

