import { prisma } from "@/lib/db"
import { readStoredFile } from "@/lib/stored-files"

/**
 * Product photos are public (they appear in emails and on pages customers open), but only photos that belong to a live
 * product are served, and the address cannot be guessed. A photo's address never changes content, so it can be cached for good.
 */
export async function GET(request: Request, { params }: { params: Promise<{ fileId: string }> }) {
  const { fileId } = await params
  const image = await prisma.productImage.findFirst({
    where: { fileId, product: { deletedAt: null, organization: { subscriptionStatus: { not: "SUSPENDED" } } } },
    select: { file: { select: { key: true, thumbKey: true, mimeType: true, sha256: true } } },
  })
  if (!image) return new Response("Not found", { status: 404 })
  const thumb = new URL(request.url).searchParams.get("size") === "thumb"
  const etag = `"${image.file.sha256}${thumb ? "-t" : ""}"`
  const headers = { "Content-Type": image.file.mimeType, "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff", ETag: etag }
  if (request.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers })
  const bytes = await readStoredFile(image.file, thumb ? "thumb" : "full")
  if (!bytes) return new Response("Not found", { status: 404 })
  return new Response(new Uint8Array(bytes), { headers })
}
