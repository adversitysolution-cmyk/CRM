-- AlterTable
ALTER TABLE "Membership" ADD COLUMN "callNumber" TEXT;

-- AlterTable
ALTER TABLE "WhatsAppAccount" ADD COLUMN "assignedToId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "WhatsAppAccount_assignedToId_key" ON "WhatsAppAccount"("assignedToId");

-- AddForeignKey
ALTER TABLE "WhatsAppAccount" ADD CONSTRAINT "WhatsAppAccount_assignedToId_fkey" FOREIGN KEY ("assignedToId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
