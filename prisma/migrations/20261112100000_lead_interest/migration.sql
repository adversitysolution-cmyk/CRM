-- CreateEnum
CREATE TYPE "InterestLevel" AS ENUM ('VERY_INTERESTED', 'INTERESTED');

-- AlterTable
ALTER TABLE "Lead" ADD COLUMN "interestLevel" "InterestLevel",
ADD COLUMN "interestReason" TEXT,
ADD COLUMN "interestAt" TIMESTAMP(3),
ADD COLUMN "interestJourneyId" TEXT;

-- CreateIndex
CREATE INDEX "Lead_organizationId_interestLevel_idx" ON "Lead"("organizationId", "interestLevel");
