import { prisma } from "@/lib/db";
import { getOrgOrNull } from "@/lib/auth";
import { assetKindFromSlug, imageResponse, readFormAsset } from "@/lib/lead-form-assets";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ formId: string; kind: string }> },
) {
  const context = await getOrgOrNull();
  if (!context || !["OWNER", "ADMIN"].includes(context.membership.role))
    return new Response("Not found", { status: 404 });
  const { formId, kind } = await params;
  const assetKind = assetKindFromSlug(kind);
  if (!assetKind) return new Response("Not found", { status: 404 });
  const asset = await prisma.leadFormAsset.findFirst({
    where: {
      formId,
      kind: assetKind,
      form: { organizationId: context.organization.id, deletedAt: null },
    },
    select: { id: true, data: true, fileId: true, form: { select: { organizationId: true } } },
  });
  if (!asset) return new Response("Not found", { status: 404 });
  const image = await readFormAsset(asset);
  if (!image) return new Response("Not found", { status: 404 });
  return imageResponse(request, image, "private, no-cache");
}
