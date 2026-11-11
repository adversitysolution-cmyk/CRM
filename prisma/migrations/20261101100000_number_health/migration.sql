-- L12: number health and opt-outs. Additive.

-- AlterTable
ALTER TABLE "WhatsAppAccount" ADD COLUMN "healthEvent" TEXT,
ADD COLUMN "healthEventAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "WhatsAppContact" ADD COLUMN "optOutSource" TEXT;
