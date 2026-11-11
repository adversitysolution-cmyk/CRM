-- Offers can have one shared code anyone can use, as well as personal codes. Additive only.

-- CreateEnum
CREATE TYPE "OfferCodeType" AS ENUM ('PERSONAL', 'SHARED');

-- AlterTable
ALTER TABLE "Offer" ADD COLUMN "codeType" "OfferCodeType" NOT NULL DEFAULT 'PERSONAL',
ADD COLUMN "sharedCode" TEXT,
ADD COLUMN "oncePerCustomer" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "OfferRedemption" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "offerId" TEXT NOT NULL,
    "leadId" TEXT,
    "redeemedById" TEXT NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OfferRedemption_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Offer_organizationId_sharedCode_key" ON "Offer"("organizationId", "sharedCode");

-- CreateIndex
CREATE INDEX "OfferRedemption_offerId_createdAt_idx" ON "OfferRedemption"("offerId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "OfferRedemption_offerId_leadId_idx" ON "OfferRedemption"("offerId", "leadId");

-- AddForeignKey
ALTER TABLE "OfferRedemption" ADD CONSTRAINT "OfferRedemption_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfferRedemption" ADD CONSTRAINT "OfferRedemption_offerId_fkey" FOREIGN KEY ("offerId") REFERENCES "Offer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfferRedemption" ADD CONSTRAINT "OfferRedemption_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE SET NULL ON UPDATE CASCADE;
