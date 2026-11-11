-- AlterTable
ALTER TABLE "LeadForm" ADD COLUMN "askStaffId" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Membership" ADD COLUMN "staffCode" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Membership_organizationId_staffCode_key" ON "Membership"("organizationId", "staffCode");
