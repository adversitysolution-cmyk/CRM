import { describe, expect, it } from "vitest"
import { load } from "cheerio"
import { composeJourneyEmail } from "@/lib/journeys/compose"
import { linksFromHtml } from "@/lib/journeys/email-compile"
import { extractLinks, normalizeLink, emailHasContent } from "@/lib/journeys/email-links"
import { validCampaignToken } from "@/lib/campaign-delivery"
import { compileEmailDesign } from "@/lib/campaign-design-compile"

describe("journey email links", () => {
  it("normalizes http(s) links and rejects other schemes", () => {
    expect(normalizeLink(" https://example.com/a ")).toBe("https://example.com/a")
    expect(normalizeLink("javascript:alert(1)")).toBeNull()
    expect(normalizeLink("mailto:a@b.co")).toBeNull()
    expect(normalizeLink("not a url")).toBeNull()
  })
  it("extracts unique links on the client and server consistently", () => {
    const html = `<a href="https://example.com/x">x</a><a href='https://example.com/x'>again</a><a href="javascript:evil()">bad</a><a href="https://example.com/y?a=1&amp;b=2">y</a>`
    expect(extractLinks(html)).toEqual(["https://example.com/x", "https://example.com/y?a=1&b=2"])
    expect(linksFromHtml(html)).toEqual(extractLinks(html))
  })
  it("compiles a design and strips unsafe HTML", () => {
    const result = compileEmailDesign({ mode: "HTML", blocks: [], simpleText: "", customHtml: `<p>Hello there friend</p><script>alert(1)</script><a href="javascript:x()">x</a><a href="https://example.com/ok">ok</a>` })
    expect(result.ok && result.html).not.toMatch(/script|javascript:/i)
    expect(result.ok && linksFromHtml(result.html)).toEqual(["https://example.com/ok"])
    expect(compileEmailDesign({ mode: "DRAG_DROP", blocks: [], simpleText: "", customHtml: "" }).ok).toBe(false)
    expect(emailHasContent(undefined)).toBe(false)
  })
})

describe("composeJourneyEmail", () => {
  const composed = composeJourneyEmail({ html: `<p>Hi</p><a href="https://example.com/book">Book</a><a href="https://example.com/other">Other</a>`, text: "Hi", messageId: "msg1", senderName: "Acme <Co>" })
  const $ = load(composed.html, null, false)
  it("routes every link through a signed click redirect", () => {
    const hrefs = $("a").map((_i, a) => $(a).attr("href")).get()
    const clicks = hrefs.filter((h) => h.includes("/api/journeys/click/msg1"))
    expect(clicks).toHaveLength(2)
    for (const href of clicks) {
      const url = new URL(href)
      const target = url.searchParams.get("url")!
      expect(validCampaignToken("jclick", "msg1", url.searchParams.get("token")!, target)).toBe(true)
      // A signature for one destination must not unlock another.
      expect(validCampaignToken("jclick", "msg1", url.searchParams.get("token")!, "https://evil.example")).toBe(false)
    }
  })
  it("adds a signed unsubscribe link and open pixel, escaping the sender name", () => {
    const unsub = new URL(composed.unsubscribeUrl)
    expect(validCampaignToken("junsub", "msg1", unsub.searchParams.get("token")!)).toBe(true)
    expect(validCampaignToken("jclick", "msg1", unsub.searchParams.get("token")!)).toBe(false)
    expect(composed.html).toContain("/api/journeys/open/msg1")
    expect(composed.html).toContain("Acme &lt;Co&gt;")
    expect(composed.text).toContain(composed.unsubscribeUrl)
  })
})

describe("pasted HTML emails", () => {
  const template = `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><title>Your Verification Code</title>
<style>.email-container{width:600px;background-color:#ffffff;padding:30px;border-radius:12px}.code{font-size:32px;letter-spacing:6px;color:#1212c8;font-weight:bold}
@media screen and (max-width:600px){.email-container{width:100%!important;padding:10px!important}}</style></head>
<body style="margin:0"><div class="email-container"><h1>YOUR BRAND</h1><p class="code">482915</p><a href="https://example.com/verify" onclick="steal()">Verify</a>
<script>alert(1)</script><form action="https://evil.example"><input name="x"></form></div></body></html>`
  const result = compileEmailDesign({ mode: "HTML", blocks: [], simpleText: "", customHtml: template })

  it("copies CSS onto elements and keeps the design, without leaking head text", () => {
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.html).toContain("background-color:#ffffff")
    expect(result.html).toContain("letter-spacing:6px")
    expect(result.html).toContain("font-size:32px")
    expect(result.html).not.toMatch(/Your Verification Code/)
    expect(result.html).not.toMatch(/<style|<head|<title|@media/i)
  })
  it("removes scripts, forms and event handlers, and says so", () => {
    if (!result.ok) throw new Error("compile failed")
    expect(result.html).not.toMatch(/<script|<form|<input|onclick|alert\(1\)|steal/i)
    expect(result.html).toContain("https://example.com/verify")
    expect(result.warnings.join(" ")).toMatch(/Scripts were removed/)
    expect(result.warnings.join(" ")).toMatch(/Forms and input fields/)
    expect(result.warnings.join(" ")).toMatch(/event handlers/i)
    expect(result.warnings.join(" ")).toMatch(/@media/)
    expect(result.warnings.join(" ")).toMatch(/copied onto the elements/)
  })
})
