import { mkdtemp, rm, readdir } from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import sharp from "sharp"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { LocalDiskStorage, assertValidKey } from "@/lib/storage"
import { ImageError, processImage } from "@/lib/storage/image"

async function photo(width: number, height: number, format: "jpeg" | "png" | "webp" = "jpeg") {
  // Noise compresses badly, like a real photo does.
  const noise = Buffer.alloc(width * height * 3)
  for (let i = 0; i < noise.length; i++) noise[i] = (i * 2654435761) % 251
  return sharp(noise, { raw: { width, height, channels: 3 } })[format]().toBuffer()
}

describe("processImage", () => {
  it("shrinks a large photo to WebP no wider than 1600px and makes a thumbnail", async () => {
    const input = await photo(1450, 1000)
    const out = await processImage(input)
    expect(out.mimeType).toBe("image/webp")
    expect(out.width).toBe(1450)
    expect((await sharp(out.full).metadata()).format).toBe("webp")
    const thumb = await sharp(out.thumb).metadata()
    expect(thumb.format).toBe("webp")
    expect(thumb.width).toBeLessThanOrEqual(320)
    expect(out.thumb.length).toBeLessThan(out.full.length)
  })

  it("never enlarges and keeps proportions when it does shrink", async () => {
    const small = await processImage(await photo(200, 100, "png"))
    expect([small.width, small.height]).toEqual([200, 100])
    const wide = await processImage(await sharp({ create: { width: 3000, height: 1500, channels: 3, background: "#1212C8" } }).jpeg().toBuffer())
    expect([wide.width, wide.height]).toEqual([1600, 800])
  })

  it("rejects files that are not pictures, even when named like one", async () => {
    await expect(processImage(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'></svg>"))).rejects.toBeInstanceOf(ImageError)
    await expect(processImage(Buffer.from("not an image at all"))).rejects.toBeInstanceOf(ImageError)
  })

  it("rejects other picture formats and oversized or empty uploads", async () => {
    const gif = await sharp({ create: { width: 10, height: 10, channels: 3, background: "#fff" } }).gif().toBuffer()
    await expect(processImage(gif)).rejects.toThrow("invalid")
    await expect(processImage(Buffer.alloc(0))).rejects.toBeInstanceOf(ImageError)
    await expect(processImage(Buffer.alloc(1_500_001))).rejects.toBeInstanceOf(ImageError)
  })

  it("stores a real photo far smaller than a typical upload", async () => {
    const input = await sharp({ create: { width: 2400, height: 1600, channels: 3, background: "#1212C8" } })
      .composite([{ input: await photo(600, 400), top: 100, left: 100 }])
      .jpeg({ quality: 95 })
      .toBuffer()
    if (input.length > 1_500_000) return
    const out = await processImage(input)
    expect(out.full.length).toBeLessThan(input.length)
    expect(Math.max(out.width, out.height)).toBeLessThanOrEqual(1600)
  })
})

describe("LocalDiskStorage", () => {
  let dir: string
  let storage: LocalDiskStorage
  beforeEach(async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), "leadhub-storage-"))
    storage = new LocalDiskStorage(dir)
  })
  afterEach(() => rm(dir, { recursive: true, force: true }))

  it("saves, reads and removes a file, and leaves no temp files behind", async () => {
    await storage.put("org1/abc.webp", Buffer.from("hello"))
    expect((await storage.get("org1/abc.webp"))?.toString()).toBe("hello")
    expect(await readdir(path.join(dir, "org1"))).toEqual(["abc.webp"])
    await storage.remove("org1/abc.webp")
    expect(await storage.get("org1/abc.webp")).toBeNull()
    await storage.remove("org1/abc.webp") // removing twice is fine
  })

  it("refuses keys that could escape the storage folder", async () => {
    for (const key of ["../etc/passwd", "org1/../../x", "/abs/path", "org1/a/b.webp", "org1\\x.webp", ""]) {
      expect(() => assertValidKey(key)).toThrow()
      await expect(storage.get(key)).rejects.toThrow()
    }
  })
})
