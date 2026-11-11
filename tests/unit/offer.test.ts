import { describe, expect, it } from "vitest"
import { checkOfferCode, generateOfferCode, normalizeOfferCode, normalizeSharedCode, offerInputSchema, offerWindow, parseMaxRedemptions, suggestSharedCode } from "@/lib/offer"
import { buildOfferEmail } from "@/lib/offer-email"

describe("offer codes", () => {
  it("makes readable codes without look-alike characters", () => {
    const code = generateOfferCode((max) => Math.floor(Math.random() * max))
    expect(code).toMatch(/^[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/)
    for (let i = 0; i < 200; i++) expect(generateOfferCode((max) => Math.floor(Math.random() * max))).not.toMatch(/[01OIL]/)
  })
  it("reads what a person types", () => {
    expect(normalizeOfferCode("k7qm 4tx9")).toBe("K7QM-4TX9")
    expect(normalizeOfferCode("K7QM4TX9")).toBe("K7QM-4TX9")
    expect(normalizeOfferCode(" K7QM-4TX9 ")).toBe("K7QM-4TX9")
  })
  it("rejects anything that cannot be a code", () => {
    for (const bad of ["", "K7QM", "K7QM-4TX90", "K7QM-4TXO", "K7QM-4TX1"]) expect(normalizeOfferCode(bad), bad).toBeNull()
  })
})

describe("shared codes", () => {
  it("ignores case, spaces and hyphens", () => {
    expect(normalizeSharedCode("launch-25")).toBe("LAUNCH25")
    expect(normalizeSharedCode(" Launch 25 ")).toBe("LAUNCH25")
  })
  it("needs 3 to 20 letters or numbers", () => {
    for (const bad of ["", "ab", "-- --", "A".repeat(21)]) expect(normalizeSharedCode(bad), bad).toBeNull()
    expect(normalizeSharedCode("ABC")).toBe("ABC")
  })
  it("suggests a code from the name", () => {
    expect(suggestSharedCode("Store opening", () => 0.5)).toBe("STORE55")
    expect(suggestSharedCode("!!!", () => 0)).toBe("OFFER10")
  })
  it("requires a usable code when the offer is shared, and none when it is personal", () => {
    const base = { name: "Launch", benefit: "10% off" }
    expect(offerInputSchema.safeParse({ ...base, codeType: "SHARED", sharedCode: "" }).success).toBe(false)
    expect(offerInputSchema.safeParse({ ...base, codeType: "SHARED", sharedCode: "LAUNCH25" }).success).toBe(true)
    expect(offerInputSchema.safeParse({ ...base, codeType: "PERSONAL" }).success).toBe(true)
  })
})

describe("checkOfferCode", () => {
  const now = new Date("2026-10-15T10:00:00Z")
  type Input = Parameters<typeof checkOfferCode>[0]
  const base: Input = { code: { status: "ISSUED", redeemedAt: null }, offer: { status: "ACTIVE", startsAt: null, endsAt: null, maxRedemptions: null }, redeemedCount: 0, now, formatDay: (date: Date) => date.toISOString().slice(0, 10) }
  const state = (patch: { redeemedCount?: number; offer?: Partial<Input["offer"]>; code?: Partial<Input["code"]> }) =>
    checkOfferCode({ ...base, redeemedCount: patch.redeemedCount ?? 0, offer: { ...base.offer, ...patch.offer }, code: { ...base.code, ...patch.code } }).state
  it("is valid when nothing stands in the way", () => expect(state({})).toBe("valid"))
  it("says used or cancelled before anything else", () => {
    expect(state({ code: { status: "REDEEMED", redeemedAt: new Date("2026-10-01T00:00:00Z") }, offer: { endsAt: new Date("2026-12-01T00:00:00Z") } })).toBe("used")
    expect(state({ code: { status: "VOID" } })).toBe("void")
  })
  it("respects the dates, the pause and the limit", () => {
    expect(state({ offer: { endsAt: new Date("2026-10-10T00:00:00Z") } })).toBe("expired")
    expect(state({ offer: { startsAt: new Date("2026-10-20T00:00:00Z") } })).toBe("not_started")
    expect(state({ offer: { status: "PAUSED" } })).toBe("paused")
    expect(state({ offer: { maxRedemptions: 5 }, redeemedCount: 5 })).toBe("limit_reached")
    expect(state({ offer: { maxRedemptions: 5 }, redeemedCount: 4 })).toBe("valid")
  })
  it("names the date when it used", () => {
    expect(checkOfferCode({ ...base, code: { status: "REDEEMED", redeemedAt: new Date("2026-10-01T00:00:00Z") } }).detail).toContain("2026-10-01")
  })
})

describe("offer form", () => {
  it("needs a name and what the customer gets, and an end date after the start", () => {
    expect(offerInputSchema.safeParse({ name: "", benefit: "x" }).success).toBe(false)
    expect(offerInputSchema.safeParse({ name: "Sorry", benefit: "" }).success).toBe(false)
    expect(offerInputSchema.safeParse({ name: "Sorry", benefit: "10% off", startsOn: "2026-10-10", endsOn: "2026-10-01" }).success).toBe(false)
    expect(offerInputSchema.safeParse({ name: "Sorry", benefit: "10% off", startsOn: "2026-10-01", endsOn: "2026-10-10" }).success).toBe(true)
  })
  it("reads the limit", () => {
    expect(parseMaxRedemptions("")).toBeNull()
    expect(parseMaxRedemptions("50")).toBe(50)
    for (const bad of ["0", "-1", "1.5", "abc"]) expect(parseMaxRedemptions(bad), bad).toBeUndefined()
  })
  it("runs from the start of the first day to the end of the last, in the company's zone", () => {
    const window = offerWindow("2026-10-01", "2026-10-31", "Asia/Kolkata")
    expect(window.startsAt?.toISOString()).toBe("2026-09-30T18:30:00.000Z")
    expect(window.endsAt?.toISOString()).toBe("2026-10-31T18:29:59.999Z")
    expect(offerWindow("", "", "Asia/Kolkata")).toEqual({ startsAt: null, endsAt: null })
  })
})

describe("buildOfferEmail", () => {
  const base = { organizationName: "Aikya Ventures", recipientName: "Asha Rao", offerName: "Sorry offer", benefit: "10% off any accessory", terms: "One per customer", code: "K7QM-4TX9", validUntil: "31 Oct 2026", note: null, claimUrl: "https://x/o/1", unsubscribeUrl: "https://x/u/1" }
  it("carries the code, the benefit and an unsubscribe link", () => {
    const mail = buildOfferEmail({ ...base, kind: "OFFER" })
    expect(mail.html).toContain("K7QM-4TX9")
    expect(mail.html).toContain("10% off any accessory")
    expect(mail.html).toContain("Unsubscribe")
    expect(mail.text).toContain("Terms: One per customer")
  })
  it("owns up in the apology and never pressures", () => {
    const mail = buildOfferEmail({ ...base, kind: "APOLOGY", productTitle: "MacBook Air M1" })
    expect(mail.subject).toContain("Sorry")
    expect(mail.html).toContain("We are sorry: MacBook Air M1 sold out")
    expect(mail.html).not.toMatch(/hurry|last chance|only \d+ left/i)
  })
  it("escapes everything typed", () => {
    const mail = buildOfferEmail({ ...base, kind: "OFFER", benefit: "<script>x</script>", note: "<img src=x onerror=1>" })
    expect(mail.html).not.toContain("<script>")
    expect(mail.html).not.toContain("<img src=x")
  })
})
