ALTER TABLE "QrChannel" ADD COLUMN "destinationUrl" TEXT;

CREATE TABLE "QrScanEvent" (
  "id" TEXT NOT NULL,
  "channelId" TEXT NOT NULL,
  "scannedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "QrScanEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "QrScanEvent_channelId_scannedAt_idx" ON "QrScanEvent"("channelId", "scannedAt" DESC);
ALTER TABLE "QrScanEvent" ADD CONSTRAINT "QrScanEvent_channelId_fkey" FOREIGN KEY ("channelId") REFERENCES "QrChannel"("id") ON DELETE CASCADE ON UPDATE CASCADE;
