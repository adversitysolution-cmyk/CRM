-- Forms can send answers to the Interested list, and a QR code can open a form. Additive only.

-- CreateEnum
CREATE TYPE "LeadFormDestination" AS ENUM ('LEADS', 'INTERESTED');

-- AlterEnum
ALTER TYPE "EnquirySource" ADD VALUE 'FORM';

-- AlterTable
ALTER TABLE "LeadForm" ADD COLUMN "destination" "LeadFormDestination" NOT NULL DEFAULT 'LEADS',
ADD COLUMN "productTypeId" TEXT;

-- AlterTable
ALTER TABLE "QrChannel" ADD COLUMN "formId" TEXT;

-- AlterTable
ALTER TABLE "ProductEnquiry" ADD COLUMN "formId" TEXT;

-- AddForeignKey
ALTER TABLE "QrChannel" ADD CONSTRAINT "QrChannel_formId_fkey" FOREIGN KEY ("formId") REFERENCES "LeadForm"("id") ON DELETE SET NULL ON UPDATE CASCADE;
