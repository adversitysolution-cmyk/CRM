import "server-only";
import { prisma } from "@/lib/db";

/** Retain submissions and source attribution while closing the public form. */
export async function archiveLeadForm(organizationId: string, formId: string) {
  return prisma.$transaction(async (tx) => {
    const form = await tx.leadForm.findFirst({
      where: { id: formId, organizationId, deletedAt: null },
      select: { sourceId: true },
    });
    if (!form) return false;
    await tx.leadForm.update({
      where: { id: formId },
      data: { deletedAt: new Date(), status: "PAUSED" },
    });
    await tx.leadSource.update({
      where: { id: form.sourceId },
      data: { active: false },
    });
    return true;
  });
}
