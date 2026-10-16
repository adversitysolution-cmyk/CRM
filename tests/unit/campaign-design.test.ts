import { describe, expect, it } from "vitest"
import { designSchema, renderBlocks, renderSimple, wrapEmailPreview } from "@/lib/campaign-design"
import { sanitizeCampaignHtml } from "@/lib/campaign-design-sanitize"

describe("campaign email design", () => {
  it("escapes block content and rejects unsafe destinations", () => {
    const html = renderBlocks([{ id: "heading", type: "title", text: '<img src=x onerror="alert(1)">' }])
    expect(html).toContain("&lt;img")
    expect(html).not.toContain("<img src=x")
    expect(designSchema.safeParse({ mode: "DRAG_DROP", blocks: [{ id: "button", type: "button", label: "Offer", url: "javascript:alert(1)" }], simpleText: "", customHtml: "" }).success).toBe(false)
  })

  it("preserves useful simple formatting without interpreting HTML", () => {
    const html = renderSimple("# Hello <script>alert(1)</script>\n\nSee **our offer** at [this link](https://example.com/offer).")
    expect(html).toContain("&lt;script&gt;")
    expect(html).toContain("<strong>our offer</strong>")
    expect(html).toContain('href="https://example.com/offer"')
  })

  it("removes active HTML before saving and isolates live preview", () => {
    const html = sanitizeCampaignHtml('<h1 style="color:#123456">Hello customer</h1><script>alert(1)</script><a href="javascript:alert(1)">bad</a><a href="https://example.com">good</a><form><input></form>')
    expect(html).toContain("Hello customer")
    expect(html).toContain('href="https://example.com"')
    expect(html).not.toContain("javascript:")
    expect(html).not.toContain("<script")
    expect(html).not.toContain("<form")
    const preview = wrapEmailPreview(html)
    expect(preview).toContain("default-src 'none'")
  })
})
