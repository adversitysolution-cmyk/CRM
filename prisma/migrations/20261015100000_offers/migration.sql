-- Offers and per-person codes that can be checked once at the counter. Additive only.

-- CreateEnum
CREATE TYPE "OfferStatus" AS ENUM ('ACTIVE', 'PAUSED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "OfferCodeStatus" AS ENUM ('ISSUED', 'REDEEMED', 'VOID');

-- CreateEnum
CREATE TYPE "OfferCodeSource" AS ENUM ('MANUAL', 'APOLOGY');

-- CreateTable
CREATE TABLE "Offer" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "benefit" TEXT NOT NULL,
    "terms" TEXT NOT NULL DEFAULT '',
    "startsAt" TIMESTAMP(3),
    "endsAt" TIMESTAMP(3),
    "maxRedemptions" INTEGER,
    "productIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "status" "OfferStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Offer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OfferCode" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "offerId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "leadId" TEXT,
    "email" TEXT,
    "emailNormalized" TEXT,
    "source" "OfferCodeSource" NOT NULL DEFAULT 'MANUAL',
    "alertId" TEXT,
    "status" "OfferCodeStatus" NOT NULL DEFAULT 'ISSUED',
    "issuedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "emailedAt" TIMESTAMP(3),
    "emailProviderId" TEXT,
    "viewedAt" TIMESTAMP(3),
    "redeemedAt" TIMESTAMP(3),
    "redeemedById" TEXT,
    "redeemNote" TEXT,

    CONSTRAINT "OfferCode_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Offer_organizationId_status_createdAt_idx" ON "Offer"("organizationId", "status", "createdAt" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "OfferCode_organizationId_code_key" ON "OfferCode"("organizationId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "OfferCode_alertId_leadId_source_key" ON "OfferCode"("alertId", "leadId", "source");

-- CreateIndex
CREATE INDEX "OfferCode_offerId_status_idx" ON "OfferCode"("offerId", "status");

-- CreateIndex
CREATE INDEX "OfferCode_leadId_idx" ON "OfferCode"("leadId");

-- CreateIndex
CREATE INDEX "OfferCode_emailProviderId_idx" ON "OfferCode"("emailProviderId");

-- AddForeignKey
ALTER TABLE "Offer" ADD CONSTRAINT "Offer_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfferCode" ADD CONSTRAINT "OfferCode_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfferCode" ADD CONSTRAINT "OfferCode_offerId_fkey" FOREIGN KEY ("offerId") REFERENCES "Offer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfferCode" ADD CONSTRAINT "OfferCode_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfferCode" ADD CONSTRAINT "OfferCode_alertId_fkey" FOREIGN KEY ("alertId") REFERENCES "StockAlert"("id") ON DELETE SET NULL ON UPDATE CASCADE;
