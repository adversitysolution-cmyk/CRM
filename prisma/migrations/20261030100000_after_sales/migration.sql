-- L10: after-sales care: warranty, a review link, and receipt links. Additive.

-- AlterEnum
ALTER TYPE "TrackedLinkKind" ADD VALUE 'RECEIPT';

-- AlterTable
ALTER TABLE "Organization" ADD COLUMN "reviewUrl" TEXT;

-- AlterTable
ALTER TABLE "Product" ADD COLUMN "warrantyMonths" INTEGER;

-- AlterTable
ALTER TABLE "ProductSale" ADD COLUMN "warrantyUntil" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "TrackedLink" ADD COLUMN "saleId" TEXT;

-- AddForeignKey
ALTER TABLE "TrackedLink" ADD CONSTRAINT "TrackedLink_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "ProductSale"("id") ON DELETE CASCADE ON UPDATE CASCADE;
