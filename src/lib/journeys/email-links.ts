import { renderBlocks, renderSimple, type EmailDesign } from "@/lib/campaign-design"

/** Client-safe: lets the editor offer link choices before the server compiles. */
export function normalizeLink(value: string): string | null {
  try {
    const url = new URL(value.trim())
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null
  } catch {
    return null
  }
}

export function designHtml(design: EmailDesign): string {
  if (design.mode === "DRAG_DROP") return renderBlocks(design.blocks)
  if (design.mode === "SIMPLE") return renderSimple(design.simpleText)
  return design.customHtml
}

export function extractLinks(html: string): string[] {
  const found = new Set<string>()
  for (const match of html.matchAll(/<a\b[^>]*?\shref\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
    const href = (match[1] ?? match[2] ?? "").replaceAll("&amp;", "&")
    const normalized = normalizeLink(href)
    if (normalized) found.add(normalized)
    if (found.size >= 50) break
  }
  return [...found]
}

export function emailHasContent(design: EmailDesign | undefined): boolean {
  if (!design) return false
  if (design.mode === "DRAG_DROP") return design.blocks.length > 0
  if (design.mode === "SIMPLE") return design.simpleText.trim().length >= 10
  return design.customHtml.trim().length >= 10
}
