import { z } from "zod"
import { escapeHtml } from "@/lib/html"

const webUrl = z.string().trim().url().refine((value) => /^https?:\/\//i.test(value), "Use an http or https URL")
const titleBlock = z.object({ id: z.string().min(1), type: z.literal("title"), text: z.string().max(300) })
const textBlock = z.object({ id: z.string().min(1), type: z.literal("text"), text: z.string().max(10_000) })
const imageBlock = z.object({ id: z.string().min(1), type: z.literal("image"), url: z.union([webUrl, z.literal("")]), alt: z.string().max(250) })
const buttonBlock = z.object({ id: z.string().min(1), type: z.literal("button"), label: z.string().max(100), url: z.union([webUrl, z.literal("")]) })
const dividerBlock = z.object({ id: z.string().min(1), type: z.literal("divider") })
const spacerBlock = z.object({ id: z.string().min(1), type: z.literal("spacer"), height: z.number().int().min(8).max(100) })
export const emailBlockSchema = z.discriminatedUnion("type", [titleBlock, textBlock, imageBlock, buttonBlock, dividerBlock, spacerBlock])
export type EmailBlock = z.infer<typeof emailBlockSchema>
export const editorModeSchema = z.enum(["DRAG_DROP", "SIMPLE", "HTML"])
export type EditorMode = z.infer<typeof editorModeSchema>
export const designSchema = z.object({
  mode: editorModeSchema,
  blocks: z.array(emailBlockSchema).max(100),
  simpleText: z.string().max(100_000),
  customHtml: z.string().max(250_000),
})
export type EmailDesign = z.infer<typeof designSchema>
export const emptyDesign: EmailDesign = { mode: "DRAG_DROP", blocks: [], simpleText: "", customHtml: "" }

function safeUrl(value: string) { return /^https?:\/\//i.test(value) ? escapeHtml(value) : "#" }

export function renderBlocks(blocks: EmailBlock[]) {
  return blocks.map((block) => {
    if (block.type === "title") return `<h1 style="font:700 30px/1.2 Arial,sans-serif;color:#171717;margin:0 0 16px">${escapeHtml(block.text || "Your headline")}</h1>`
    if (block.type === "text") return `<p style="font:16px/1.6 Arial,sans-serif;color:#333;margin:0 0 18px;white-space:pre-wrap">${escapeHtml(block.text || "Your message goes here")}</p>`
    if (block.type === "image") return block.url ? `<img src="${safeUrl(block.url)}" alt="${escapeHtml(block.alt)}" style="display:block;max-width:100%;height:auto;margin:0 0 18px;border-radius:12px">` : `<div style="border:1px dashed #c8c3ba;border-radius:12px;padding:36px;text-align:center;color:#777;margin-bottom:18px">Add an image URL</div>`
    if (block.type === "button") return `<p style="margin:8px 0 24px"><a href="${safeUrl(block.url)}" style="display:inline-block;background:#171717;color:white;text-decoration:none;font:600 14px Arial,sans-serif;padding:14px 20px;border-radius:9px">${escapeHtml(block.label || "Button")}</a></p>`
    if (block.type === "divider") return `<hr style="border:0;border-top:1px solid #e5e0d7;margin:24px 0">`
    return `<div style="height:${block.height}px;line-height:${block.height}px">&nbsp;</div>`
  }).join("\n")
}

function inlineMarkdown(value: string) {
  const escaped = escapeHtml(value)
  return escaped
    .replace(/\[([^\]]{1,100})\]\((https?:\/\/[^\s)]+)\)/g, (_match, label: string, url: string) => `<a href="${safeUrl(url)}" style="color:#2563eb">${label}</a>`)
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/_([^_]+)_/g, "<em>$1</em>")
}

export function renderSimple(text: string) {
  return text.split(/\n\s*\n/).map((paragraph) => {
    const value = paragraph.trim()
    if (!value) return ""
    if (value.startsWith("# ")) return `<h1 style="font:700 28px/1.2 Arial,sans-serif;color:#171717;margin:0 0 16px">${inlineMarkdown(value.slice(2))}</h1>`
    return `<p style="font:16px/1.6 Arial,sans-serif;color:#333;margin:0 0 18px">${inlineMarkdown(value).replaceAll("\n", "<br>")}</p>`
  }).join("\n")
}

export function wrapEmailPreview(body: string) {
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src https: http: data:; style-src 'unsafe-inline'; font-src 'none'; form-action 'none'"></head><body style="margin:0;background:#f5f3ef;padding:24px 10px"><main style="box-sizing:border-box;max-width:640px;min-height:280px;margin:auto;padding:32px;background:#fff;border:1px solid #e6e2dc;border-radius:14px;overflow-wrap:anywhere">${body}</main></body></html>`
}

/**
 * The page a preview iframe shows. The iframe is sandboxed (no scripts) and this
 * adds a policy that blocks everything except inline styles and images.
 * Block and simple-editor emails are centred in a 640px column, like a real
 * email client; pasted HTML is shown as it is, because it brings its own layout.
 */
export function previewDocument(body: string, mode: EditorMode) {
  const wrapped = mode === "HTML" ? body : `<main style="box-sizing:border-box;max-width:640px;margin:0 auto;padding:28px 24px;overflow-wrap:anywhere">${body}</main>`
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src https: http: data:; style-src 'unsafe-inline'; font-src 'none'; form-action 'none'"><style>html,body{margin:0;background:#fff;font-family:Arial,Helvetica,sans-serif;color:#222}img{max-width:100%;height:auto}</style></head><body>${wrapped}</body></html>`
}
