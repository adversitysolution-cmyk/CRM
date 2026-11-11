-- L5: a journey can be put on hold for one lead when a person takes over. Additive.

-- AlterEnum
ALTER TYPE "JourneyEnrollmentStatus" ADD VALUE 'ON_HOLD';

-- AlterTable
ALTER TABLE "JourneyEnrollment"
  ADD COLUMN "heldAt" TIMESTAMP(3),
  ADD COLUMN "heldReason" TEXT,
  ADD COLUMN "heldFromStatus" "JourneyEnrollmentStatus",
  ADD COLUMN "heldRemainingMinutes" INTEGER,
  ADD COLUMN "resumedAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "JourneyEnrollment_leadId_status_idx" ON "JourneyEnrollment"("leadId", "status");
