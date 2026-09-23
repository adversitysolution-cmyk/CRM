-- AlterTable
ALTER TABLE "PipelineStage" ADD COLUMN     "allowEmail" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "allowMeeting" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "allowPayment" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "allowQuotation" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "allowWebhook" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "allowWhatsApp" BOOLEAN NOT NULL DEFAULT true;
