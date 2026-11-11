-- L8: stock alerts can go over WhatsApp, price drops get alerts, and a lead can carry "what is holding them back". Additive.

-- CreateEnum
CREATE TYPE "StockAlertChannel" AS ENUM ('EMAIL', 'WHATSAPP');

-- CreateEnum
CREATE TYPE "StockAlertKind" AS ENUM ('RESTOCK', 'PRICE_DROP');

-- AlterTable
ALTER TABLE "Organization" ADD COLUMN "stockAlertWhatsApp" JSONB NOT NULL DEFAULT '{}';

-- AlterTable
ALTER TABLE "Lead" ADD COLUMN "barrier" TEXT, ADD COLUMN "barrierAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "StockAlert"
  ADD COLUMN "kind" "StockAlertKind" NOT NULL DEFAULT 'RESTOCK',
  ADD COLUMN "oldPrice" DECIMAL(12,2),
  ADD COLUMN "newPrice" DECIMAL(12,2);

-- AlterTable
ALTER TABLE "StockAlertRecipient"
  ADD COLUMN "channel" "StockAlertChannel" NOT NULL DEFAULT 'EMAIL',
  ADD COLUMN "phone" TEXT;

-- CreateIndex
CREATE INDEX "Lead_organizationId_barrier_idx" ON "Lead"("organizationId", "barrier");
