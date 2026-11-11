CREATE TYPE "Gender" AS ENUM ('MALE', 'FEMALE', 'OTHER', 'PREFER_NOT_TO_SAY');
CREATE TYPE "StageHandlerType" AS ENUM ('KEEP_CURRENT', 'TELECALLER', 'TEAM');

ALTER TABLE "Membership" ADD COLUMN "gender" "Gender";

CREATE TABLE "Team" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Team_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "TeamMembership" (
    "id" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "membershipId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TeamMembership_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Team_organizationId_name_key" ON "Team"("organizationId", "name");
CREATE INDEX "Team_organizationId_active_idx" ON "Team"("organizationId", "active");
CREATE UNIQUE INDEX "TeamMembership_teamId_membershipId_key" ON "TeamMembership"("teamId", "membershipId");
CREATE INDEX "TeamMembership_membershipId_idx" ON "TeamMembership"("membershipId");

ALTER TABLE "Team" ADD CONSTRAINT "Team_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TeamMembership" ADD CONSTRAINT "TeamMembership_teamId_fkey"
  FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TeamMembership" ADD CONSTRAINT "TeamMembership_membershipId_fkey"
  FOREIGN KEY ("membershipId") REFERENCES "Membership"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PipelineStage"
  ADD COLUMN "handlerType" "StageHandlerType" NOT NULL DEFAULT 'KEEP_CURRENT',
  ADD COLUMN "handlerTeamId" TEXT;

UPDATE "PipelineStage"
SET "handlerType" = 'TELECALLER'
WHERE "defaultAssigneeRole" = 'TELECALLER';

ALTER TABLE "PipelineStage" DROP COLUMN "defaultAssigneeRole";
CREATE INDEX "PipelineStage_handlerTeamId_idx" ON "PipelineStage"("handlerTeamId");
ALTER TABLE "PipelineStage" ADD CONSTRAINT "PipelineStage_handlerTeamId_fkey"
  FOREIGN KEY ("handlerTeamId") REFERENCES "Team"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "LeadStageChange"
  ADD COLUMN "fromAssigneeName" TEXT,
  ADD COLUMN "toAssigneeName" TEXT,
  ADD COLUMN "assignmentTeamName" TEXT;

-- Superseded by the fixed backend team handoff algorithm. Admins choose a
-- stage team; distribution strategy is intentionally not configurable.
DROP TABLE IF EXISTS "AssignmentRule";
DROP TYPE IF EXISTS "AssignmentType";
