-- Sales with their money value, to customers in LeadHub or to anyone else. Additive only.

-- AlterTable
ALTER TABLE "ProductVariant" ADD COLUMN "costPrice" DECIMAL(12,2);

-- CreateTable
CREATE TABLE "ProductSale" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "variantId" TEXT,
    "leadId" TEXT,
    "buyerLabel" TEXT,
    "productName" TEXT NOT NULL,
    "variantLabel" TEXT NOT NULL DEFAULT '',
    "quantity" INTEGER NOT NULL,
    "unitPrice" DECIMAL(12,2),
    "unitCost" DECIMAL(12,2),
    "note" TEXT,
    "stockMovementId" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductSale_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ProductSale_organizationId_createdAt_idx" ON "ProductSale"("organizationId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "ProductSale_productId_createdAt_idx" ON "ProductSale"("productId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "ProductSale_leadId_createdAt_idx" ON "ProductSale"("leadId", "createdAt" DESC);

-- AddForeignKey
ALTER TABLE "ProductSale" ADD CONSTRAINT "ProductSale_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductSale" ADD CONSTRAINT "ProductSale_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductSale" ADD CONSTRAINT "ProductSale_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "ProductVariant"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductSale" ADD CONSTRAINT "ProductSale_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE SET NULL ON UPDATE CASCADE;
