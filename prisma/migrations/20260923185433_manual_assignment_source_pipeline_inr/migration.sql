/*
  Warnings:

  - You are about to drop the `AssignmentRule` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "AssignmentRule" DROP CONSTRAINT "AssignmentRule_pipelineStageId_fkey";

-- DropForeignKey
ALTER TABLE "AssignmentRule" DROP CONSTRAINT "AssignmentRule_targetUserId_fkey";

-- AlterTable
ALTER TABLE "LeadSource" ADD COLUMN     "pipelineId" TEXT;

-- AlterTable
ALTER TABLE "Payment" ALTER COLUMN "currency" SET DEFAULT 'INR';

-- AlterTable
ALTER TABLE "Quotation" ALTER COLUMN "currency" SET DEFAULT 'INR';

-- DropTable
DROP TABLE "AssignmentRule";

-- DropEnum
DROP TYPE "AssignmentType";

-- AddForeignKey
ALTER TABLE "LeadSource" ADD CONSTRAINT "LeadSource_pipelineId_fkey" FOREIGN KEY ("pipelineId") REFERENCES "Pipeline"("id") ON DELETE SET NULL ON UPDATE CASCADE;
