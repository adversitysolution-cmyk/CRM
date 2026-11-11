import { describe, expect, it } from "vitest"
import { MAX_SEND_PER_ACTION, checkSelection, firstReady, repeatCutoff, suggestedSelection, type WaitingPerson } from "@/lib/stock-alert"
import { buildStockAlertEmail } from "@/lib/stock-alert-email"

const person = (leadId: string, patch: Partial<WaitingPerson> = {}): WaitingPerson => ({
  interestId: `i-${leadId}`, leadId, name: leadId, email: `${leadId}@x.com`, phone: null, whatsapp: false, wants: "Any version", askedAt: new Date(), state: "ready", reason: null, couldBuyElsewhere: false, ...patch,
})

describe("choosing who to tell", () => {
  const people = [person("a"), person("b", { state: "notified", reason: "Told on 1 Oct" }), person("c", { couldBuyElsewhere: true }), person("d"), person("e", { state: "blocked", reason: "Unsubscribed" }), person("f")]
  it("takes the first N who can be emailed, in order, skipping the rest", () => {
    expect(firstReady(people, 2)).toEqual(["a", "c"])
    expect(firstReady(people, 0)).toEqual([])
    expect(firstReady(people, 99)).toEqual(["a", "c", "d", "f"])
  })
  it("suggests as many people as there are items, only those truly waiting", () => {
    expect(suggestedSelection(people, 1)).toEqual(["a"])
    expect(suggestedSelection(people, 2)).toEqual(["a", "d"])
    expect(suggestedSelection(people, 0)).toEqual([])
    expect(suggestedSelection(Array.from({ length: 100 }, (_, i) => person(`p${i}`)), 100)).toHaveLength(MAX_SEND_PER_ACTION)
  })
  it("separates who can be sent to from who cannot, with reasons", () => {
    const result = checkSelection(["a", "b", "e", "zzz"], people)
    expect(result.sendable.map((p) => p.leadId)).toEqual(["a"])
    expect(result.rejected).toEqual([{ leadId: "b", reason: "Told on 1 Oct" }, { leadId: "e", reason: "Unsubscribed" }, { leadId: "zzz", reason: "Not on the waiting list" }])
  })
  it("counts the repeat window back from now", () => {
    const now = new Date("2026-10-14T00:00:00Z")
    expect(repeatCutoff(now).toISOString()).toBe("2026-10-07T00:00:00.000Z")
  })
})

describe("buildStockAlertEmail", () => {
  const base = { organizationName: "Aikya Ventures", recipientName: "Asha Rao", productName: "MacBook Air M1", versionLabel: "8 GB · 256 GB", price: "₹42,000", details: [{ label: "Chip", value: "Apple M1" }], imageUrl: "https://app.example.com/api/product-images/abc", available: 1, note: null, detailsUrl: "https://app.example.com/s/r1?token=t", unsubscribeUrl: "https://app.example.com/u/r1?token=t" }
  it("says what came back, how many are really there, and that nothing is held", () => {
    const mail = buildStockAlertEmail(base)
    expect(mail.subject).toBe("MacBook Air M1 (8 GB · 256 GB) is back in stock")
    expect(mail.html).toContain("Hi Asha,")
    expect(mail.html).toContain("1 is available right now")
    expect(mail.html).toContain("cannot hold items for anyone")
    expect(mail.html).toContain("View details")
    expect(mail.html).toContain("Unsubscribe")
    expect(mail.text).toContain("Unsubscribe: https://app.example.com/u/r1?token=t")
  })
  it("uses the plural for more than one", () => {
    expect(buildStockAlertEmail({ ...base, available: 4 }).html).toContain("4 are available right now")
  })
  it("never lets typed text become markup", () => {
    const mail = buildStockAlertEmail({ ...base, recipientName: "<b>x</b>", productName: "<script>alert(1)</script>", note: "<img src=x onerror=alert(1)>", details: [{ label: "<i>", value: "\"quoted\"" }] })
    expect(mail.html).not.toContain("<script>")
    expect(mail.html).not.toContain("<img src=x")
    expect(mail.html).not.toContain("<b>x</b>")
    expect(mail.html).toContain("&lt;script&gt;")
  })
  it("works without a photo, a price, a version or a name", () => {
    const mail = buildStockAlertEmail({ ...base, imageUrl: null, price: null, versionLabel: "", recipientName: null, details: [] })
    expect(mail.html).toContain("Hello,")
    expect(mail.html).not.toContain("<img")
    expect(mail.subject).toBe("MacBook Air M1 is back in stock")
  })
})
