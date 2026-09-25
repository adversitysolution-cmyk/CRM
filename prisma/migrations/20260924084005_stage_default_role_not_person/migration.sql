-- Replace PipelineStage.defaultAssigneeId (a specific person) with
-- defaultAssigneeRole (a role label only, TELECALLER or MEMBER). No
-- automatic reassignment is driven by this field anymore.
ALTER TABLE "PipelineStage" DROP CONSTRAINT "PipelineStage_defaultAssigneeId_fkey";

ALTER TABLE "PipelineStage" DROP COLUMN "defaultAssigneeId",
ADD COLUMN     "defaultAssigneeRole" "MemberRole";
