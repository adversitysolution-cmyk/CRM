import { prisma } from "@/lib/db";
import { imageResponse } from "@/lib/lead-form-assets";
import { readStoredFile } from "@/lib/stored-files";

/** The background photo or logo of a scratch card. Served only while the campaign is open to customers. */
export async function GET(request: Request, { params }: { params: Promise<{ campaignId: string; kind: string }> }) {
  const { campaignId, kind } = await params;
  if (kind !== "background" && kind !== "logo") return new Response("Not found", { status: 404 });
  const campaign = await prisma.scratchCardCampaign.findFirst({
    where: { id: campaignId, status: { not: "ARCHIVED" }, organization: { subscriptionStatus: { not: "SUSPENDED" } } },
    select: { backgroundFileId: true, logoFileId: true, organizationId: true },
  });
  const fileId = kind === "background" ? campaign?.backgroundFileId : campaign?.logoFileId;
  if (!fileId) return new Response("Not found", { status: 404 });
  const file = await prisma.storedFile.findFirst({ where: { id: fileId, organizationId: campaign!.organizationId } });
  const bytes = file ? await readStoredFile(file) : null;
  if (!file || !bytes) return new Response("Not found", { status: 404 });
  return imageResponse(request, { bytes, mimeType: file.mimeType, etag: file.sha256 }, "public, max-age=300");
}
