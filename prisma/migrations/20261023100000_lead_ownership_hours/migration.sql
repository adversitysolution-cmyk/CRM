-- L1-L3: working hours, after-hours reply, fair lead assignment, reply deadlines and the lead event log. All additive.

-- AlterTable
ALTER TABLE "Organization"
  ADD COLUMN "businessHours" JSONB,
  ADD COLUMN "afterHoursReplyEnabled" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "afterHoursReplyText" TEXT,
  ADD COLUMN "autoAssignLeads" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "firstResponseMinutes" INTEGER NOT NULL DEFAULT 15,
  ADD COLUMN "reassignOnMiss" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "Membership" ADD COLUMN "availableForLeads" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "Lead"
  ADD COLUMN "awaitingReplySince" TIMESTAMP(3),
  ADD COLUMN "arrivedWhileClosed" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "replyDueAt" TIMESTAMP(3),
  ADD COLUMN "replyEscalatedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "WhatsAppContact" ADD COLUMN "lastAutoReplyAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "PipelineAssignee" (
    "id" TEXT NOT NULL,
    "pipelineId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PipelineAssignee_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LeadEvent" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "actorId" TEXT,
    "summary" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LeadEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PipelineAssignee_userId_idx" ON "PipelineAssignee"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "PipelineAssignee_pipelineId_userId_key" ON "PipelineAssignee"("pipelineId", "userId");

-- CreateIndex
CREATE INDEX "LeadEvent_leadId_createdAt_idx" ON "LeadEvent"("leadId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "LeadEvent_organizationId_type_createdAt_idx" ON "LeadEvent"("organizationId", "type", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "Lead_organizationId_awaitingReplySince_idx" ON "Lead"("organizationId", "awaitingReplySince");

-- CreateIndex
CREATE INDEX "Lead_organizationId_assignedToId_awaitingReplySince_idx" ON "Lead"("organizationId", "assignedToId", "awaitingReplySince");

-- AddForeignKey
ALTER TABLE "PipelineAssignee" ADD CONSTRAINT "PipelineAssignee_pipelineId_fkey" FOREIGN KEY ("pipelineId") REFERENCES "Pipeline"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PipelineAssignee" ADD CONSTRAINT "PipelineAssignee_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeadEvent" ADD CONSTRAINT "LeadEvent_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeadEvent" ADD CONSTRAINT "LeadEvent_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeadEvent" ADD CONSTRAINT "LeadEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
