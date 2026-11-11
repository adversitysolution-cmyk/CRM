-- AlterEnum
ALTER TYPE "SourceType" ADD VALUE 'WHATSAPP';

-- AlterTable
ALTER TABLE "WhatsAppContact" ADD COLUMN "blockedAt" TIMESTAMP(3);
