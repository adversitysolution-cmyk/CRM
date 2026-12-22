import { describe, expect, it } from "vitest"
import { campaignRange, checkScratchCard, discountFor, drawPrize, phoneKey, scratchCampaignInputSchema, scratchWindow, tierFor, tierProblems } from "@/lib/scratch-card"

const fmt = (date: Date) => date.toISOString().slice(0, 10)

describe("phoneKey", () => {
  it("matches the same person across formats", () => {
    expect(phoneKey("+91 98765 43210")).toBe("9876543210")
    expect(phoneKey("98765-43210")).toBe("9876543210")
    expect(phoneKey("919876543210")).toBe("9876543210")
  })
  it("refuses numbers too short to match on", () => {
    expect(phoneKey("12345")).toBeNull()
    expect(phoneKey(null)).toBeNull()
  })
})

describe("discountFor", () => {
  it("takes a percentage off the whole sale", () => {
    expect(discountFor(1000, { discountType: "PERCENT", discountValue: 10 })).toEqual({ discount: 100, newTotal: 900 })
  })
  it("rounds percentages to paise", () => {
    expect(discountFor(999, { discountType: "PERCENT", discountValue: 15 })).toEqual({ discount: 149.85, newTotal: 849.15 })
  })
  it("caps a fixed amount at the sale total", () => {
    expect(discountFor(300, { discountType: "AMOUNT", discountValue: 500 })).toEqual({ discount: 300, newTotal: 0 })
  })
  it("takes a fixed amount off", () => {
    expect(discountFor(2000, { discountType: "AMOUNT", discountValue: 250 })).toEqual({ discount: 250, newTotal: 1750 })
  })
})

describe("checkScratchCard", () => {
  const now = new Date("2026-12-16T10:00:00Z")
  type Campaign = { status: "ACTIVE" | "PAUSED" | "ARCHIVED"; startsAt: Date | null; endsAt: Date | null }
  const active: Campaign = { status: "ACTIVE", startsAt: null, endsAt: null }
  const check = (card: { status: "ISSUED" | "REDEEMED" | "VOID"; redeemedAt: Date | null }, campaign: Campaign = active) =>
    checkScratchCard({ card, campaign, now, formatDay: fmt }).state

  it("is valid when issued to an active campaign", () => {
    expect(check({ status: "ISSUED", redeemedAt: null })).toBe("valid")
  })
  it("refuses a used or cancelled card whatever the dates say", () => {
    expect(check({ status: "REDEEMED", redeemedAt: now })).toBe("used")
    expect(check({ status: "VOID", redeemedAt: null })).toBe("void")
  })
  it("stops cards when the campaign is paused or archived", () => {
    expect(check({ status: "ISSUED", redeemedAt: null }, { ...active, status: "PAUSED" })).toBe("paused")
    expect(check({ status: "ISSUED", redeemedAt: null }, { ...active, status: "ARCHIVED" })).toBe("paused")
  })
  it("reports expired and not-yet-started campaigns", () => {
    expect(check({ status: "ISSUED", redeemedAt: null }, { ...active, endsAt: new Date("2026-12-01T00:00:00Z") })).toBe("expired")
    expect(check({ status: "ISSUED", redeemedAt: null }, { ...active, startsAt: new Date("2027-01-01T00:00:00Z") })).toBe("not_started")
  })
})

describe("scratchWindow", () => {
  it("runs from the start of the first day to the end of the last, in the company's time zone", () => {
    const window = scratchWindow("2026-12-01", "2026-12-31", "Asia/Kolkata")
    expect(window.startsAt?.toISOString()).toBe("2026-11-30T18:30:00.000Z")
    expect(window.endsAt?.toISOString()).toBe("2026-12-31T18:29:59.999Z")
  })
  it("leaves open ends open", () => {
    expect(scratchWindow("", "", "Asia/Kolkata")).toEqual({ startsAt: null, endsAt: null })
  })
})

describe("campaignRange and drawPrize", () => {
  it("uses the single value when no range is set", () => {
    expect(campaignRange({ discountValue: 10, discountMin: null, discountMax: null })).toEqual({ min: 10, max: 10 })
  })
  it("orders the range even when entered backwards", () => {
    expect(campaignRange({ discountValue: 0, discountMin: 30, discountMax: 5 })).toEqual({ min: 5, max: 30 })
  })
  it("draws a whole number inside the range, both ends included", () => {
    const range = { min: 5, max: 30 }
    expect(drawPrize(range, () => 0)).toBe(5)
    expect(drawPrize(range, () => 0.999999)).toBe(30)
    for (let i = 0; i < 200; i++) {
      const value = drawPrize(range)
      expect(Number.isInteger(value) && value >= 5 && value <= 30).toBe(true)
    }
  })
  it("returns the single value when the range is one number", () => {
    expect(drawPrize({ min: 15, max: 15 }, () => 0.7)).toBe(15)
  })
})

describe("scratchCampaignInputSchema range rules", () => {
  const base = { name: "Christmas", headline: "Merry Christmas", prize: "A surprise discount", discountType: "PERCENT" as const, startsOn: "", endsOn: "" }
  it("accepts a valid range", () => {
    expect(scratchCampaignInputSchema.safeParse({ ...base, discountMin: "5", discountMax: "30" }).success).toBe(true)
  })
  it("refuses a range that runs backwards", () => {
    const result = scratchCampaignInputSchema.safeParse({ ...base, discountMin: "40", discountMax: "10" })
    expect(result.success).toBe(false)
  })
  it("refuses a percentage above 100", () => {
    expect(scratchCampaignInputSchema.safeParse({ ...base, discountMin: "5", discountMax: "150" }).success).toBe(false)
  })
  it("refuses an empty smallest value", () => {
    expect(scratchCampaignInputSchema.safeParse({ ...base, discountMin: "", discountMax: "30" }).success).toBe(false)
  })
})

describe("budget tiers", () => {
  const tiers = [
    { budgetMin: 15000, budgetMax: 25000, discountMin: 1500, discountMax: 2000 },
    { budgetMin: 25001, budgetMax: 40000, discountMin: 2000, discountMax: 3000 },
    { budgetMin: 40001, budgetMax: 100000, discountMin: 4000, discountMax: 5000 },
  ]
  it("picks the tier that covers the budget, with both ends included", () => {
    expect(tierFor(tiers, 15000)?.discountMax).toBe(2000)
    expect(tierFor(tiers, 25000)?.discountMax).toBe(2000)
    expect(tierFor(tiers, 30000)?.discountMin).toBe(2000)
    expect(tierFor(tiers, 60000)?.discountMin).toBe(4000)
  })
  it("returns nothing for a budget no tier covers", () => {
    expect(tierFor(tiers, 5000)).toBeNull()
    expect(tierFor(tiers, 0)).toBeNull()
  })
  it("refuses tiers whose budget ranges overlap, or whose ranges run backwards", () => {
    expect(tierProblems([{ budgetMin: "15000", budgetMax: "25000", discountMin: "1500", discountMax: "2000" }, { budgetMin: "20000", budgetMax: "30000", discountMin: "2000", discountMax: "3000" }])).toMatch(/overlap/)
    expect(tierProblems([{ budgetMin: "30000", budgetMax: "20000", discountMin: "1500", discountMax: "2000" }])).toMatch(/largest budget/)
    expect(tierProblems([{ budgetMin: "15000", budgetMax: "25000", discountMin: "2000", discountMax: "1500" }])).toMatch(/largest discount/)
    expect(tierProblems([{ budgetMin: "15000", budgetMax: "25000", discountMin: "1500", discountMax: "2000" }])).toBeNull()
  })
  it("requires fixed rupee amounts when tiers are used", () => {
    const base = { name: "Laptop", headline: "Win", prize: "Off", startsOn: "", endsOn: "", discountMin: "", discountMax: "" }
    const tier = { budgetMin: "15000", budgetMax: "25000", discountMin: "1500", discountMax: "2000" }
    expect(scratchCampaignInputSchema.safeParse({ ...base, discountType: "AMOUNT", tiers: [tier] }).success).toBe(true)
    expect(scratchCampaignInputSchema.safeParse({ ...base, discountType: "PERCENT", tiers: [tier] }).success).toBe(false)
  })
})

import { googleFontHref, parseScratchDesign, resolveScratchDesign, SCRATCH_FONTS } from "@/lib/scratch-design"

describe("card design", () => {
  it("uses the preset when nothing is saved", () => {
    const design = resolveScratchDesign({ theme: "CHRISTMAS", design: {}, hasPhoto: false, hasLogo: false });
    expect(design.preset).toBe("CHRISTMAS");
    expect(design.colors.accent).toBe("#0E5A3C");
    expect(design.background.mode).toBe("GRADIENT");
  });
  it("applies the owner's changes on top of the preset", () => {
    const design = resolveScratchDesign({ theme: "CLASSIC", design: { preset: "CLASSIC", colors: { accent: "#B91C1C" }, font: "greatvibes" }, hasPhoto: false, hasLogo: false });
    expect(design.colors.accent).toBe("#B91C1C");
    expect(design.font).toBe("greatvibes");
    expect(design.fontFamily).toContain("Great Vibes");
  });
  it("falls back to a solid background when the photo is missing", () => {
    const design = resolveScratchDesign({ theme: "CLASSIC", design: { background: { mode: "PHOTO" } }, hasPhoto: false, hasLogo: false });
    expect(design.background.mode).toBe("COLOR");
  });
  it("uses the photo only when the file exists", () => {
    const design = resolveScratchDesign({ theme: "CLASSIC", design: { background: { mode: "PHOTO" } }, hasPhoto: true, hasLogo: true });
    expect(design.background.mode).toBe("PHOTO");
    expect(design.hasLogo).toBe(true);
  });
  it("drops invalid saved values and keeps the defaults", () => {
    const parsed = parseScratchDesign({ colors: { accent: "red" }, font: "comic-sans" });
    expect(parsed.colors.accent).toBeUndefined();
    expect(parsed.font).toBeUndefined();
  });
  it("offers at least ten fonts, each with a unique key", () => {
    expect(SCRATCH_FONTS.length).toBeGreaterThanOrEqual(10);
    expect(new Set(SCRATCH_FONTS.map((font) => font.key)).size).toBe(SCRATCH_FONTS.length);
  });
  it("builds a font link for the chosen family only", () => {
    expect(googleFontHref("playfair")).toContain("family=Playfair+Display:wght@400;700");
  });
});

describe("per-element fonts", () => {
  it("uses each element's own font, and the card font for the rest", () => {
    const design = resolveScratchDesign({ theme: "CLASSIC", design: { font: "montserrat", fonts: { headline: "greatvibes", terms: "cinzel" } }, hasPhoto: false, hasLogo: false });
    expect(design.fontFamilies.headline).toContain("Great Vibes");
    expect(design.fontFamilies.terms).toContain("Cinzel");
    expect(design.fontFamilies.body).toContain("Montserrat");
    expect(design.fontFamilies.button).toContain("Montserrat");
  });
  it("loads every font the card uses, once each", () => {
    const design = resolveScratchDesign({ theme: "CLASSIC", design: { font: "montserrat", fonts: { headline: "greatvibes", terms: "greatvibes" } }, hasPhoto: false, hasLogo: false });
    expect(design.fontKeys.sort()).toEqual(["greatvibes", "montserrat"]);
  });
});
