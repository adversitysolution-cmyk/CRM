-- CreateEnum
CREATE TYPE "LeadFormKind" AS ENUM ('LEAD_CAPTURE', 'SIGNUP', 'UNSUBSCRIBE');

-- CreateEnum
CREATE TYPE "LeadFormStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'PAUSED');

-- CreateEnum
CREATE TYPE "LeadFormAssetKind" AS ENUM ('LOGO', 'HERO');

-- CreateEnum
CREATE TYPE "LeadFormSubmissionStatus" AS ENUM ('RECEIVED', 'PENDING_CONFIRMATION', 'CONFIRMED', 'REJECTED');

-- CreateEnum
CREATE TYPE "EmailConsentStatus" AS ENUM ('PENDING', 'SUBSCRIBED', 'UNSUBSCRIBED');

-- AlterEnum
ALTER TYPE "SourceType" ADD VALUE 'FORM';

-- CreateTable
CREATE TABLE "LeadForm" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "LeadFormKind" NOT NULL,
    "status" "LeadFormStatus" NOT NULL DEFAULT 'DRAFT',
    "definition" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "publishedAt" TIMESTAMP(3),

    CONSTRAINT "LeadForm_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LeadFormAsset" (
    "id" TEXT NOT NULL,
    "formId" TEXT NOT NULL,
    "kind" "LeadFormAssetKind" NOT NULL,
    "mimeType" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LeadFormAsset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LeadFormSubmission" (
    "id" TEXT NOT NULL,
    "formId" TEXT NOT NULL,
    "leadId" TEXT,
    "emailNormalized" TEXT NOT NULL,
    "answers" JSONB NOT NULL,
    "status" "LeadFormSubmissionStatus" NOT NULL DEFAULT 'RECEIVED',
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LeadFormSubmission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmailConsent" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "emailNormalized" TEXT NOT NULL,
    "status" "EmailConsentStatus" NOT NULL DEFAULT 'PENDING',
    "sourceFormId" TEXT,
    "confirmedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmailConsent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "LeadForm_sourceId_key" ON "LeadForm"("sourceId");

-- CreateIndex
CREATE INDEX "LeadForm_organizationId_status_updatedAt_idx" ON "LeadForm"("organizationId", "status", "updatedAt" DESC);

-- CreateIndex
CREATE INDEX "LeadForm_organizationId_kind_updatedAt_idx" ON "LeadForm"("organizationId", "kind", "updatedAt" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "LeadFormAsset_formId_kind_key" ON "LeadFormAsset"("formId", "kind");

-- CreateIndex
CREATE INDEX "LeadFormSubmission_formId_submittedAt_idx" ON "LeadFormSubmission"("formId", "submittedAt" DESC);

-- CreateIndex
CREATE INDEX "LeadFormSubmission_leadId_idx" ON "LeadFormSubmission"("leadId");

-- CreateIndex
CREATE UNIQUE INDEX "LeadFormSubmission_formId_emailNormalized_key" ON "LeadFormSubmission"("formId", "emailNormalized");

-- CreateIndex
CREATE INDEX "EmailConsent_organizationId_status_idx" ON "EmailConsent"("organizationId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "EmailConsent_organizationId_emailNormalized_key" ON "EmailConsent"("organizationId", "emailNormalized");

-- AddForeignKey
ALTER TABLE "LeadForm" ADD CONSTRAINT "LeadForm_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeadForm" ADD CONSTRAINT "LeadForm_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "LeadSource"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeadFormAsset" ADD CONSTRAINT "LeadFormAsset_formId_fkey" FOREIGN KEY ("formId") REFERENCES "LeadForm"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeadFormSubmission" ADD CONSTRAINT "LeadFormSubmission_formId_fkey" FOREIGN KEY ("formId") REFERENCES "LeadForm"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeadFormSubmission" ADD CONSTRAINT "LeadFormSubmission_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailConsent" ADD CONSTRAINT "EmailConsent_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
