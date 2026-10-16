-- QR codes, the product finder form, and the Interested list (people who asked for a product, who are not leads). Additive only.

-- CreateEnum
CREATE TYPE "EnquiryOutcome" AS ENUM ('IN_STOCK', 'OUT_OF_STOCK', 'NOT_IN_CATALOGUE');

-- CreateEnum
CREATE TYPE "EnquiryStatus" AS ENUM ('OPEN', 'CLOSED');

-- CreateEnum
CREATE TYPE "EnquirySource" AS ENUM ('QR', 'IMPORT', 'MANUAL');

-- CreateEnum
CREATE TYPE "QrChannelStatus" AS ENUM ('ACTIVE', 'PAUSED');

-- AlterTable
ALTER TABLE "StockAlertRecipient" ADD COLUMN "enquiryId" TEXT;

-- CreateTable
CREATE TABLE "QrChannel" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "typeId" TEXT,
    "intro" TEXT NOT NULL DEFAULT '',
    "status" "QrChannelStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "QrChannel_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QrScanDay" (
    "channelId" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "scans" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "QrScanDay_pkey" PRIMARY KEY ("channelId","day")
);

-- CreateTable
CREATE TABLE "ProductEnquiry" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "channelId" TEXT,
    "source" "EnquirySource" NOT NULL DEFAULT 'QR',
    "name" TEXT,
    "email" TEXT,
    "emailNormalized" TEXT,
    "phone" TEXT,
    "typeId" TEXT,
    "typeName" TEXT,
    "selections" JSONB NOT NULL DEFAULT '[]',
    "wantText" TEXT NOT NULL DEFAULT '',
    "outcome" "EnquiryOutcome" NOT NULL,
    "productId" TEXT,
    "productName" TEXT,
    "variantIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "status" "EnquiryStatus" NOT NULL DEFAULT 'OPEN',
    "consentEmail" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt" TIMESTAMP(3),
    "emailedAt" TIMESTAMP(3),

    CONSTRAINT "ProductEnquiry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "QrChannel_code_key" ON "QrChannel"("code");

-- CreateIndex
CREATE INDEX "QrChannel_organizationId_createdAt_idx" ON "QrChannel"("organizationId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "ProductEnquiry_organizationId_status_createdAt_idx" ON "ProductEnquiry"("organizationId", "status", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "ProductEnquiry_organizationId_outcome_status_idx" ON "ProductEnquiry"("organizationId", "outcome", "status");

-- CreateIndex
CREATE INDEX "ProductEnquiry_productId_status_idx" ON "ProductEnquiry"("productId", "status");

-- CreateIndex
CREATE INDEX "ProductEnquiry_channelId_idx" ON "ProductEnquiry"("channelId");

-- AddForeignKey
ALTER TABLE "QrChannel" ADD CONSTRAINT "QrChannel_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QrScanDay" ADD CONSTRAINT "QrScanDay_channelId_fkey" FOREIGN KEY ("channelId") REFERENCES "QrChannel"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductEnquiry" ADD CONSTRAINT "ProductEnquiry_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductEnquiry" ADD CONSTRAINT "ProductEnquiry_channelId_fkey" FOREIGN KEY ("channelId") REFERENCES "QrChannel"("id") ON DELETE SET NULL ON UPDATE CASCADE;
