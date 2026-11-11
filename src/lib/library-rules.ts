/** What may go into the file library, checked by what the bytes really are and not by what the file claims to be. */

export const MAX_LIBRARY_BYTES = 8 * 1024 * 1024

export type LibraryType = { mime: "application/pdf" | "image/jpeg" | "image/png"; ext: "pdf" | "jpg" | "png"; whatsapp: "document" | "image" }

export function sniffFileType(bytes: Uint8Array): LibraryType | null {
  const startsWith = (...signature: number[]) => signature.every((byte, index) => bytes[index] === byte)
  if (startsWith(0x25, 0x50, 0x44, 0x46, 0x2d)) return { mime: "application/pdf", ext: "pdf", whatsapp: "document" } // %PDF-
  if (startsWith(0xff, 0xd8, 0xff)) return { mime: "image/jpeg", ext: "jpg", whatsapp: "image" }
  if (startsWith(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return { mime: "image/png", ext: "png", whatsapp: "image" }
  return null
}

/** A file name safe to store and to show: no folders, no odd characters, never empty. */
export function safeFileName(name: string, ext: string): string {
  const base = name.replace(/\.[A-Za-z0-9]{1,5}$/, "").replace(/[^A-Za-z0-9 _()-]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80)
  return `${base || "file"}.${ext}`
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}
