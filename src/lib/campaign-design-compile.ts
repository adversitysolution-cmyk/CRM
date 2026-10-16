import "server-only"
import sanitizeHtml from "sanitize-html"
import juice from "juice/client"
import { renderBlocks, renderSimple, type EmailDesign } from "@/lib/campaign-design"
import { sanitizeCampaignHtml } from "@/lib/campaign-design-sanitize"

const stripTags = (html: string) => sanitizeHtml(html, { allowedTags: [], allowedAttributes: {} })

/**
 * Email apps ignore most <style> blocks, so a pasted template's CSS is copied
 * onto the elements themselves first (inlined); only then is the HTML cleaned.
 * If inlining ever fails the original is kept and still sanitised.
 */
function inlineStyles(html: string) {
  try {
    return juice(html, { removeStyleTags: true, preserveMediaQueries: false, applyStyleTags: true, applyWidthAttributes: false, applyHeightAttributes: false })
  } catch {
    return html
  }
}

/** Plain-language notes about what cleaning removed, so the preview never surprises anyone. */
export function describeRemovals(html: string): string[] {
  const notes: string[] = []
  if (/<script\b/i.test(html)) notes.push("Scripts were removed: email apps block them.")
  if (/<(form|input|button|select|textarea)\b/i.test(html)) notes.push("Forms and input fields were removed: they don’t work inside email.")
  if (/<(iframe|embed|object|video|audio)\b/i.test(html)) notes.push("Embedded media (iframes, video, audio) was removed. Use an image that links to it instead.")
  if (/\son[a-z]+\s*=/i.test(html)) notes.push("Event handlers like onclick were removed.")
  if (/@media\b/i.test(html)) notes.push("Responsive @media rules can’t be kept; the layout uses your inline sizes instead.")
  if (/<link\b[^>]*stylesheet/i.test(html)) notes.push("Linked stylesheets were removed. Put your CSS in a <style> block or inline.")
  if (/<style\b/i.test(html)) notes.push("Your <style> rules were copied onto the elements, as email apps expect.")
  return notes
}

/**
 * Turns a saved design into sanitised HTML + plain text. Shared by campaigns
 * and journeys so both enforce identical content rules.
 */
export function compileEmailDesign(design: EmailDesign): { ok: true; html: string; text: string; warnings: string[] } | { ok: false; message: string } {
  if (design.mode === "DRAG_DROP") {
    if (design.blocks.length === 0) return { ok: false, message: "Add at least one content block" }
    if (design.blocks.some((block) => (block.type === "image" || block.type === "button") && !block.url)) {
      return { ok: false, message: "Add a destination URL for each image and button" }
    }
  }
  if (design.mode === "SIMPLE" && design.simpleText.trim().length < 10) {
    return { ok: false, message: "Write at least 10 characters in your email" }
  }
  const inlined = design.mode === "HTML" ? inlineStyles(design.customHtml) : ""
  if (design.mode === "HTML" && stripTags(sanitizeCampaignHtml(inlined)).trim().length < 10) {
    return { ok: false, message: "Your HTML email needs at least 10 characters of visible text" }
  }
  const html = design.mode === "DRAG_DROP"
    ? renderBlocks(design.blocks)
    : design.mode === "SIMPLE"
      ? renderSimple(design.simpleText)
      : sanitizeCampaignHtml(inlined)
  const text = design.mode === "DRAG_DROP"
    ? design.blocks.map((block) => block.type === "title" || block.type === "text" ? block.text : block.type === "button" ? `${block.label} ${block.url}` : "").filter(Boolean).join("\n\n")
    : design.mode === "SIMPLE" ? design.simpleText : stripTags(html)
  return { ok: true, html, text, warnings: design.mode === "HTML" ? describeRemovals(design.customHtml) : [] }
}
