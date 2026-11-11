import { describe, expect, it } from "vitest"
import { quickReplySchema, renderReply, unknownVariables } from "@/lib/quick-replies"
import { formatBytes, safeFileName, sniffFileType } from "@/lib/library-rules"
import { isLikelyBot, newLinkToken, timesPhrase } from "@/lib/link-rules"

describe("saved replies", () => {
  it("fills the customer's first name, the company and the sender", () => {
    expect(renderReply("Hi {name}, this is {agent} from {company}.", { name: "Asha Kumar", company: "TechNest", agent: "Ravi Shetty" })).toBe("Hi Asha, this is Ravi from TechNest.")
  })
  it("falls back politely when the name is unknown", () => {
    expect(renderReply("Hi {name}!", { name: null, company: "TechNest", agent: null })).toBe("Hi there!")
    expect(renderReply("{agent}", { name: null, company: "TechNest", agent: null })).toBe("TechNest")
  })
  it("flags variables nobody will fill", () => {
    expect(unknownVariables("Hi {name}, your {nmae} and {company} and {order}")).toEqual(["{nmae}", "{order}"])
    expect(unknownVariables("Plain message")).toEqual([])
  })
  it("needs a title and a message", () => {
    expect(quickReplySchema.safeParse({ title: "", body: "x" }).success).toBe(false)
    expect(quickReplySchema.safeParse({ title: "EMI options", body: "" }).success).toBe(false)
    expect(quickReplySchema.safeParse({ title: "EMI options", body: "We offer 3, 6 and 9 month EMI." }).success).toBe(true)
  })
})

describe("library files", () => {
  const bytes = (...values: number[]) => Uint8Array.from([...values, 0, 0, 0, 0, 0, 0])
  it("recognises a PDF, JPEG and PNG by their first bytes", () => {
    expect(sniffFileType(bytes(0x25, 0x50, 0x44, 0x46, 0x2d))?.mime).toBe("application/pdf")
    expect(sniffFileType(bytes(0xff, 0xd8, 0xff))?.whatsapp).toBe("image")
    expect(sniffFileType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))?.ext).toBe("png")
  })
  it("refuses anything else, whatever its name says", () => {
    expect(sniffFileType(new TextEncoder().encode("<html><script>alert(1)</script>"))).toBeNull()
    expect(sniffFileType(bytes(0x4d, 0x5a))).toBeNull() // a Windows program
  })
  it("makes a safe file name", () => {
    expect(safeFileName("../../etc/passwd.pdf", "pdf")).toBe("etc passwd.pdf")
    expect(safeFileName("Price list Oct 2026.PDF", "pdf")).toBe("Price list Oct 2026.pdf")
    expect(safeFileName("???", "png")).toBe("file.png")
  })
  it("shows sizes in plain words", () => {
    expect(formatBytes(500)).toBe("500 B")
    expect(formatBytes(2048)).toBe("2 KB")
    expect(formatBytes(3.5 * 1024 * 1024)).toBe("3.5 MB")
  })
})

describe("tracked links", () => {
  it("makes long, different tokens", () => {
    const a = newLinkToken()
    expect(a).toMatch(/^[A-Za-z0-9_-]{12}$/)
    expect(newLinkToken()).not.toBe(a)
  })
  it("does not count link previews and crawlers as the customer opening it", () => {
    expect(isLikelyBot("WhatsApp/2.23.20.0 A")).toBe(true)
    expect(isLikelyBot("facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)")).toBe(true)
    expect(isLikelyBot("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)")).toBe(true)
    expect(isLikelyBot("curl/8.4.0")).toBe(true)
    expect(isLikelyBot(null)).toBe(true)
  })
  it("counts real browsers", () => {
    expect(isLikelyBot("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1")).toBe(false)
    expect(isLikelyBot("Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36")).toBe(false)
  })
  it("words the number of times", () => {
    expect(timesPhrase(1)).toBe("for the first time")
    expect(timesPhrase(2)).toBe("again (2nd time)")
    expect(timesPhrase(3)).toBe("again (3rd time)")
    expect(timesPhrase(11)).toBe("again (11th time)")
    expect(timesPhrase(22)).toBe("again (22nd time)")
  })
})
