-- AlterTable
ALTER TABLE "Lead" ADD COLUMN     "budgetRange" TEXT,
ADD COLUMN     "decisionMaker" BOOLEAN,
ADD COLUMN     "qualificationNote" TEXT,
ADD COLUMN     "qualifiedAt" TIMESTAMP(3),
ADD COLUMN     "qualifiedById" TEXT,
ADD COLUMN     "serviceInterest" TEXT,
ADD COLUMN     "timeline" TEXT;

-- AlterTable
ALTER TABLE "PipelineStage" ADD COLUMN     "requiresQualification" BOOLEAN NOT NULL DEFAULT false;

-- AddForeignKey
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_qualifiedById_fkey" FOREIGN KEY ("qualifiedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
