-- Stock on hand per version, with a log of every change. Additive only.

-- CreateEnum
CREATE TYPE "StockReason" AS ENUM ('OPENING', 'RECEIVED', 'SOLD', 'RETURNED', 'REMOVED', 'CORRECTION');

-- AlterTable
ALTER TABLE "Organization" ADD COLUMN "productLabelPlural" TEXT NOT NULL DEFAULT 'Products',
ADD COLUMN "productLabelSingular" TEXT NOT NULL DEFAULT 'Product';

-- AlterTable
ALTER TABLE "Product" ADD COLUMN "lowStockAt" INTEGER NOT NULL DEFAULT 2;

-- AlterTable
ALTER TABLE "ProductVariant" ADD COLUMN "stockOnHand" INTEGER NOT NULL DEFAULT 0;

-- Stock can never go below zero, whatever the application does.
ALTER TABLE "ProductVariant" ADD CONSTRAINT "ProductVariant_stockOnHand_nonnegative" CHECK ("stockOnHand" >= 0);

-- CreateTable
CREATE TABLE "StockMovement" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "variantId" TEXT NOT NULL,
    "delta" INTEGER NOT NULL,
    "quantityAfter" INTEGER NOT NULL,
    "reason" "StockReason" NOT NULL,
    "note" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StockMovement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StockMovement_variantId_createdAt_idx" ON "StockMovement"("variantId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "StockMovement_productId_createdAt_idx" ON "StockMovement"("productId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "StockMovement_organizationId_createdAt_idx" ON "StockMovement"("organizationId", "createdAt" DESC);

-- AddForeignKey
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "ProductVariant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
