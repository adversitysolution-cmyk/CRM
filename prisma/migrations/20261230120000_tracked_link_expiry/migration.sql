-- AlterTable
ALTER TABLE "TrackedLink" ADD COLUMN     "expiresAt" TIMESTAMP(3),
ADD COLUMN     "revokedAt" TIMESTAMP(3);
