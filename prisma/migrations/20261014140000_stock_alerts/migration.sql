-- Back-in-stock alerts that wait for an owner or admin to approve them. Additive only.

-- CreateEnum
CREATE TYPE "StockAlertStatus" AS ENUM ('OPEN', 'DISMISSED');

-- CreateEnum
CREATE TYPE "StockAlertRecipientStatus" AS ENUM ('SENDING', 'SENT', 'FAILED');

-- CreateTable
CREATE TABLE "StockAlert" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "variantId" TEXT NOT NULL,
    "status" "StockAlertStatus" NOT NULL DEFAULT 'OPEN',
    "stockWhenCreated" INTEGER NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "resolvedAt" TIMESTAMP(3),
    "resolvedById" TEXT,

    CONSTRAINT "StockAlert_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StockAlertRecipient" (
    "id" TEXT NOT NULL,
    "alertId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "variantId" TEXT NOT NULL,
    "leadId" TEXT,
    "email" TEXT NOT NULL,
    "emailNormalized" TEXT NOT NULL,
    "name" TEXT,
    "status" "StockAlertRecipientStatus" NOT NULL DEFAULT 'SENDING',
    "error" TEXT,
    "providerId" TEXT,
    "sentById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sentAt" TIMESTAMP(3),
    "clickedAt" TIMESTAMP(3),

    CONSTRAINT "StockAlertRecipient_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StockAlert_organizationId_status_createdAt_idx" ON "StockAlert"("organizationId", "status", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "StockAlert_variantId_status_idx" ON "StockAlert"("variantId", "status");

-- CreateIndex
CREATE INDEX "StockAlertRecipient_alertId_idx" ON "StockAlertRecipient"("alertId");

-- CreateIndex
CREATE INDEX "StockAlertRecipient_organizationId_leadId_productId_sentAt_idx" ON "StockAlertRecipient"("organizationId", "leadId", "productId", "sentAt");

-- CreateIndex
CREATE INDEX "StockAlertRecipient_providerId_idx" ON "StockAlertRecipient"("providerId");

-- AddForeignKey
ALTER TABLE "StockAlert" ADD CONSTRAINT "StockAlert_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockAlert" ADD CONSTRAINT "StockAlert_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockAlert" ADD CONSTRAINT "StockAlert_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "ProductVariant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockAlertRecipient" ADD CONSTRAINT "StockAlertRecipient_alertId_fkey" FOREIGN KEY ("alertId") REFERENCES "StockAlert"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockAlertRecipient" ADD CONSTRAINT "StockAlertRecipient_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockAlertRecipient" ADD CONSTRAINT "StockAlertRecipient_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE SET NULL ON UPDATE CASCADE;
