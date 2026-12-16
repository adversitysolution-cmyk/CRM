-- CreateEnum
CREATE TYPE "ScratchCampaignStatus" AS ENUM ('ACTIVE', 'PAUSED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "ScratchDiscountType" AS ENUM ('PERCENT', 'AMOUNT');

-- CreateEnum
CREATE TYPE "ScratchCardStatus" AS ENUM ('ISSUED', 'REDEEMED', 'VOID');

-- CreateTable
CREATE TABLE "ScratchCardCampaign" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "headline" TEXT NOT NULL,
    "prize" TEXT NOT NULL,
    "terms" TEXT NOT NULL DEFAULT '',
    "discountType" "ScratchDiscountType" NOT NULL,
    "discountValue" DECIMAL(12,2) NOT NULL,
    "startsAt" TIMESTAMP(3),
    "endsAt" TIMESTAMP(3),
    "status" "ScratchCampaignStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ScratchCardCampaign_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ScratchCard" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "phoneKey" TEXT NOT NULL,
    "leadId" TEXT,
    "status" "ScratchCardStatus" NOT NULL DEFAULT 'ISSUED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revealedAt" TIMESTAMP(3),
    "redeemedAt" TIMESTAMP(3),
    "redeemedById" TEXT,
    "saleId" TEXT,
    "discountAmount" DECIMAL(12,2),

    CONSTRAINT "ScratchCard_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ScratchCardCampaign_organizationId_status_idx" ON "ScratchCardCampaign"("organizationId", "status");

-- CreateIndex
CREATE INDEX "ScratchCard_organizationId_phoneKey_idx" ON "ScratchCard"("organizationId", "phoneKey");

-- CreateIndex
CREATE INDEX "ScratchCard_campaignId_status_idx" ON "ScratchCard"("campaignId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "ScratchCard_organizationId_code_key" ON "ScratchCard"("organizationId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "ScratchCard_campaignId_phoneKey_key" ON "ScratchCard"("campaignId", "phoneKey");

-- AddForeignKey
ALTER TABLE "ScratchCardCampaign" ADD CONSTRAINT "ScratchCardCampaign_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScratchCard" ADD CONSTRAINT "ScratchCard_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScratchCard" ADD CONSTRAINT "ScratchCard_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "ScratchCardCampaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScratchCard" ADD CONSTRAINT "ScratchCard_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE SET NULL ON UPDATE CASCADE;

