-- L11: website tracking. Additive.

-- AlterTable
ALTER TABLE "Organization" ADD COLUMN "trackingKey" TEXT,
ADD COLUMN "trackingDomains" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- CreateTable
CREATE TABLE "SiteVisitor" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "visitorKey" TEXT NOT NULL,
    "leadId" TEXT,
    "firstSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "firstSource" TEXT,

    CONSTRAINT "SiteVisitor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SitePageView" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "visitorId" TEXT NOT NULL,
    "host" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "title" TEXT,
    "productId" TEXT,
    "viewedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SitePageView_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Organization_trackingKey_key" ON "Organization"("trackingKey");
CREATE UNIQUE INDEX "SiteVisitor_organizationId_visitorKey_key" ON "SiteVisitor"("organizationId", "visitorKey");
CREATE INDEX "SiteVisitor_leadId_idx" ON "SiteVisitor"("leadId");
CREATE INDEX "SiteVisitor_organizationId_lastSeenAt_idx" ON "SiteVisitor"("organizationId", "lastSeenAt" DESC);
CREATE INDEX "SitePageView_organizationId_viewedAt_idx" ON "SitePageView"("organizationId", "viewedAt" DESC);
CREATE INDEX "SitePageView_visitorId_viewedAt_idx" ON "SitePageView"("visitorId", "viewedAt" DESC);
CREATE INDEX "SitePageView_productId_viewedAt_idx" ON "SitePageView"("productId", "viewedAt");

-- AddForeignKey
ALTER TABLE "SiteVisitor" ADD CONSTRAINT "SiteVisitor_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SiteVisitor" ADD CONSTRAINT "SiteVisitor_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "SitePageView" ADD CONSTRAINT "SitePageView_visitorId_fkey" FOREIGN KEY ("visitorId") REFERENCES "SiteVisitor"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SitePageView" ADD CONSTRAINT "SitePageView_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE;
