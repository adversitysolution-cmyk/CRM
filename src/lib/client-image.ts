/**
 * Shrinks a photo in the browser before it is sent: phone photos are several MB, but the server only needs about 1600 px.
 * This keeps uploads fast and well under the size the proxy allows. The server checks and compresses it again.
 */
export async function shrinkImage(file: File, maxSide = 1600, quality = 0.85): Promise<File> {
  if (!file.type.startsWith("image/")) throw new Error("Choose a photo (PNG, JPEG or WebP)")
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" })
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement("canvas")
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", quality))
    if (blob) return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".webp", { type: "image/webp" })
  } catch {
    // Fall through: send the original if it is small enough.
  }
  if (file.size <= 900_000) return file
  throw new Error("This photo could not be prepared. Try a smaller one")
}
