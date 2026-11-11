-- N1: a WhatsApp number can be connected through the client's own Meta app. Additive.

-- AlterTable
ALTER TABLE "WhatsAppAccount" ADD COLUMN "appSecretEncrypted" TEXT;
