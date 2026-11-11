import sharp from "sharp"

export const MAX_UPLOAD_BYTES = 1_500_000
const MAX_INPUT_PIXELS = 40_000_000
const FULL_SIZE = 1600
const THUMB_SIZE = 320
const ALLOWED = new Set(["jpeg", "png", "webp"])

export type ProcessedImage = {
  full: Buffer
  thumb: Buffer
  width: number
  height: number
  mimeType: "image/webp"
}

export class ImageError extends Error {}

/**
 * Turns an uploaded picture into what we keep: a WebP no larger than 1600 px, plus a 320 px thumbnail.
 * The file type is read from the bytes themselves (never the name or the browser's claim), the photo
 * is turned upright, and camera details such as GPS location are dropped.
 */
export async function processImage(input: Buffer): Promise<ProcessedImage> {
  if (input.length === 0 || input.length > MAX_UPLOAD_BYTES)
    throw new ImageError("Choose a PNG, JPEG, or WebP image under 1.5 MB")
  const open = () => sharp(input, { limitInputPixels: MAX_INPUT_PIXELS, failOn: "error" })
  try {
    const meta = await open().metadata()
    if (!meta.format || !ALLOWED.has(meta.format)) throw new ImageError("The image file type is invalid")
    const { data, info } = await open()
      .rotate()
      .resize({ width: FULL_SIZE, height: FULL_SIZE, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer({ resolveWithObject: true })
    const thumb = await sharp(data)
      .resize({ width: THUMB_SIZE, height: THUMB_SIZE, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 75 })
      .toBuffer()
    return { full: data, thumb, width: info.width, height: info.height, mimeType: "image/webp" }
  } catch (error) {
    if (error instanceof ImageError) throw error
    throw new ImageError("The image could not be read. Try another file")
  }
}
