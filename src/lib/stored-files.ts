import { createHash, randomBytes } from "node:crypto"
import { prisma } from "@/lib/db"
import { getStorage } from "@/lib/storage"
import { processImage } from "@/lib/storage/image"

export type FileVariant = "full" | "thumb"

/** Compresses an image, saves it to file storage and records where it is. Nothing image-sized touches the database. */
export async function saveImage(organizationId: string, input: Buffer) {
  const image = await processImage(input)
  const name = randomBytes(12).toString("hex")
  const key = `${organizationId}/${name}.webp`
  const thumbKey = `${organizationId}/${name}-thumb.webp`
  const storage = getStorage()
  await storage.put(key, image.full)
  try {
    await storage.put(thumbKey, image.thumb)
    return await prisma.storedFile.create({
      data: {
        organizationId,
        key,
        thumbKey,
        mimeType: image.mimeType,
        byteSize: image.full.length,
        width: image.width,
        height: image.height,
        sha256: createHash("sha256").update(image.full).digest("hex"),
      },
    })
  } catch (error) {
    await Promise.allSettled([storage.remove(key), storage.remove(thumbKey)])
    throw error
  }
}

export async function readStoredFile(file: { key: string; thumbKey: string }, variant: FileVariant = "full") {
  return getStorage().get(variant === "thumb" ? file.thumbKey : file.key)
}

/** Removes the record and both files. Missing files are fine. */
export async function deleteStoredFile(id: string) {
  const file = await prisma.storedFile.findUnique({ where: { id }, select: { key: true, thumbKey: true } })
  if (!file) return
  await prisma.storedFile.deleteMany({ where: { id } })
  const storage = getStorage()
  await Promise.allSettled([storage.remove(file.key), storage.remove(file.thumbKey)])
}
