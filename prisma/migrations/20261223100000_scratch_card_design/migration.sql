-- AlterTable
ALTER TABLE "ScratchCardCampaign" ADD COLUMN     "backgroundFileId" TEXT,
ADD COLUMN     "design" JSONB NOT NULL DEFAULT '{}',
ADD COLUMN     "logoFileId" TEXT;

