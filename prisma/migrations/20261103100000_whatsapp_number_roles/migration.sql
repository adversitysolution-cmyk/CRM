-- CreateEnum
CREATE TYPE "WhatsAppNumberRole" AS ENUM ('CAMPAIGNS', 'SUPPORT', 'BOTH', 'BACKUP');

-- AlterTable
ALTER TABLE "WhatsAppAccount" ADD COLUMN "role" "WhatsAppNumberRole" NOT NULL DEFAULT 'BOTH',
ADD COLUMN "pointToSupport" BOOLEAN NOT NULL DEFAULT false;
