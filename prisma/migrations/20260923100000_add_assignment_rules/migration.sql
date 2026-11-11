CREATE TYPE "AssignmentType" AS ENUM ('SPECIFIC_USER', 'ROLE_ROUND_ROBIN', 'LEAST_LOADED');
CREATE TABLE "AssignmentRule" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "pipelineStageId" TEXT NOT NULL,
  "type" "AssignmentType" NOT NULL,
  "targetUserId" TEXT,
  "targetRole" "MemberRole",
  "lastAssignedUserId" TEXT,
  CONSTRAINT "AssignmentRule_pipelineStageId_fkey" FOREIGN KEY ("pipelineStageId") REFERENCES "PipelineStage"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "AssignmentRule_targetUserId_fkey" FOREIGN KEY ("targetUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "AssignmentRule_pipelineStageId_key" ON "AssignmentRule"("pipelineStageId");
