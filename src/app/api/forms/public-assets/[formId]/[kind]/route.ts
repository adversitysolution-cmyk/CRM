import { prisma } from "@/lib/db";
import { assetKindFromSlug, imageResponse, readFormAsset } from "@/lib/lead-form-assets";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ formId: string; kind: string }> },
) {
  const { formId, kind } = await params;
  const assetKind = assetKindFromSlug(kind);
  if (!assetKind) return new Response("Not found", { status: 404 });
  const asset = await prisma.leadFormAsset.findFirst({
    where: {
      formId,
      kind: assetKind,
      form: {
        status: "PUBLISHED",
        deletedAt: null,
        source: { active: true },
        organization: { subscriptionStatus: { not: "SUSPENDED" } },
      },
    },
    select: { id: true, data: true, fileId: true, form: { select: { organizationId: true } } },
  });
  if (!asset) return new Response("Not found", { status: 404 });
  const image = await readFormAsset(asset);
  if (!image) return new Response("Not found", { status: 404 });
  return imageResponse(request, image, "public, max-age=60");
}
