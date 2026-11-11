-- Optional email for low-stock warnings. Additive only.
ALTER TABLE "Organization" ADD COLUMN "lowStockEmail" BOOLEAN NOT NULL DEFAULT false;
