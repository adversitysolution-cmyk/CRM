import { prisma } from "@/lib/db"
import { deleteStoredFile, readStoredFile, saveImage } from "@/lib/stored-files"

export type FormAssetImage = { bytes: Buffer; mimeType: string; etag: string }

const KINDS = { logo: "LOGO", hero: "HERO", inline: "INLINE" } as const
export type FormAssetSlug = keyof typeof KINDS

export function assetKindFromSlug(slug: string) {
  return slug in KINDS ? KINDS[slug as FormAssetSlug] : null
}

/**
 * Reads a form image from file storage. Images uploaded before file storage existed are still in the
 * database; the first time one is read it is compressed, moved to file storage, and removed from the
 * database, so old forms clean themselves up without a manual step.
 */
export async function readFormAsset(
  asset: { id: string; data: Uint8Array | null; fileId: string | null; form: { organizationId: string } },
): Promise<FormAssetImage | null> {
  if (asset.fileId) {
    const file = await prisma.storedFile.findUnique({ where: { id: asset.fileId } })
    const bytes = file ? await readStoredFile(file) : null
    return file && bytes ? { bytes, mimeType: file.mimeType, etag: file.sha256 } : null
  }
  if (!asset.data) return null
  const file = await saveImage(asset.form.organizationId, Buffer.from(asset.data))
  // Only one request may claim the old row; a concurrent one throws its copy away and uses the winner's.
  const claimed = await prisma.leadFormAsset.updateMany({
    where: { id: asset.id, fileId: null },
    data: { fileId: file.id, data: null, mimeType: file.mimeType },
  })
  if (claimed.count === 0) {
    await deleteStoredFile(file.id)
    const current = await prisma.leadFormAsset.findUnique({ where: { id: asset.id }, select: { fileId: true } })
    if (!current?.fileId) return null
    return readFormAsset({ ...asset, data: null, fileId: current.fileId })
  }
  const bytes = await readStoredFile(file)
  return bytes ? { bytes, mimeType: file.mimeType, etag: file.sha256 } : null
}

export function imageResponse(request: Request, image: FormAssetImage, cacheControl: string) {
  const etag = `"${image.etag}"`
  const headers = {
    "Content-Type": image.mimeType,
    "Cache-Control": cacheControl,
    "X-Content-Type-Options": "nosniff",
    ETag: etag,
  }
  if (request.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers })
  return new Response(new Uint8Array(image.bytes), { headers })
}
