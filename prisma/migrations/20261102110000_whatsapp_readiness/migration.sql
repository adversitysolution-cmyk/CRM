-- N2: what Meta last said about each WhatsApp number. Additive; empty until the first check.

-- AlterTable
ALTER TABLE "WhatsAppAccount" ADD COLUMN "phoneStatus" TEXT,
ADD COLUMN "nameStatus" TEXT,
ADD COLUMN "codeVerification" TEXT,
ADD COLUMN "accountReview" TEXT,
ADD COLUMN "businessVerification" TEXT,
ADD COLUMN "subscribed" BOOLEAN,
ADD COLUMN "checkOk" BOOLEAN,
ADD COLUMN "checkedAt" TIMESTAMP(3);
