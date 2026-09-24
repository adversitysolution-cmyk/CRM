-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "QuotationStatus" ADD VALUE 'NEGOTIATION';
ALTER TYPE "QuotationStatus" ADD VALUE 'APPROVED';
ALTER TYPE "QuotationStatus" ADD VALUE 'DECLINED';

-- AlterTable
ALTER TABLE "Membership" ADD COLUMN     "title" TEXT;

-- AlterTable
ALTER TABLE "Organization" ADD COLUMN     "quotationTermsText" TEXT,
ADD COLUMN     "quotationValidityDays" INTEGER NOT NULL DEFAULT 15;

-- AlterTable
ALTER TABLE "PipelineStage" ADD COLUMN     "defaultAssigneeId" TEXT;

-- CreateTable
CREATE TABLE "QuotationStatusChange" (
    "id" TEXT NOT NULL,
    "quotationId" TEXT NOT NULL,
    "fromStatus" "QuotationStatus" NOT NULL,
    "toStatus" "QuotationStatus" NOT NULL,
    "changedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QuotationStatusChange_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "QuotationStatusChange_quotationId_createdAt_idx" ON "QuotationStatusChange"("quotationId", "createdAt");

-- AddForeignKey
ALTER TABLE "PipelineStage" ADD CONSTRAINT "PipelineStage_defaultAssigneeId_fkey" FOREIGN KEY ("defaultAssigneeId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuotationStatusChange" ADD CONSTRAINT "QuotationStatusChange_quotationId_fkey" FOREIGN KEY ("quotationId") REFERENCES "Quotation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuotationStatusChange" ADD CONSTRAINT "QuotationStatusChange_changedById_fkey" FOREIGN KEY ("changedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
