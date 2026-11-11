import { describe, expect, it } from "vitest"
import { warrantyEnd, purchaseTokensFor, cleanReviewUrl } from "@/lib/after-sales-rules"
import { fillTokens, purchaseTokensIn } from "@/lib/journeys/whatsapp-rules"
import { evaluateCondition, conditionConfigSchema, ruleProblem } from "@/lib/journeys/conditions"
import { templatesFor, buildPlanGraph } from "@/lib/journeys/plan-templates"
import { planSchedule } from "@/lib/journeys/plan-schedule"

const baseLead = { stageId: null, sourceId: null, pipelineId: null, barrier: null, assignedToId: null, phone: null, email: null, value: null, data: null }

describe("warranty", () => {
  it("adds whole months", () => {
    expect(warrantyEnd(new Date("2027-03-12T10:00:00Z"), 12)?.toISOString()).toBe("2028-03-12T10:00:00.000Z")
  })
  it("ends on the last day of a shorter month", () => {
    expect(warrantyEnd(new Date("2027-01-31T00:00:00Z"), 1)?.toISOString()).toBe("2027-02-28T00:00:00.000Z")
    expect(warrantyEnd(new Date("2027-08-31T00:00:00Z"), 6)?.toISOString()).toBe("2028-02-29T00:00:00.000Z")
  })
  it("is empty when no warranty is promised", () => {
    expect(warrantyEnd(new Date(), null)).toBeNull()
    expect(warrantyEnd(new Date(), 0)).toBeNull()
  })
})

describe("after-sales tokens", () => {
  const purchase = purchaseTokensFor({ productName: "MacBook Air", variantLabel: "M3, 16 GB", unitPrice: { toString: () => "114900" }, createdAt: new Date("2027-03-12T10:00:00Z"), warrantyUntil: new Date("2028-03-12T10:00:00Z") }, { timeZone: "Asia/Kolkata", receiptLink: "https://x/r/abc", reviewUrl: "https://x/review" })
  it("fills every purchase token", () => {
    const text = fillTokens("Hi {first_name}, {product} for {price} on {purchase_date}, warranty to {warranty_until}. {receipt_link} {review_link}", { name: "Asha Kumar", company: "TechNest", purchase })
    expect(text).toBe("Hi Asha, MacBook Air (M3, 16 GB) for ₹1,14,900 on 12 Mar 2027, warranty to 12 Mar 2028. https://x/r/abc https://x/review")
  })
  it("falls back sensibly without a purchase", () => {
    expect(fillTokens("Enjoying {product}?", { name: null, company: "TechNest" })).toBe("Enjoying your purchase?")
  })
  it("leaves a price that was never entered out", () => {
    const none = purchaseTokensFor({ productName: "Mouse", variantLabel: "", unitPrice: null, createdAt: new Date(), warrantyUntil: null }, { timeZone: "UTC", receiptLink: null, reviewUrl: null })
    expect(none.price).toBeNull()
    expect(none.version).toBeNull()
  })
  it("spots purchase tokens", () => {
    expect(purchaseTokensIn("{first_name} {review_link}")).toEqual(["{review_link}"])
    expect(purchaseTokensIn("{first_name}")).toEqual([])
  })
  it("accepts only web addresses as a review link", () => {
    expect(cleanReviewUrl("https://g.page/r/abc")).toBe("https://g.page/r/abc")
    expect(cleanReviewUrl("javascript:alert(1)")).toBeNull()
    expect(cleanReviewUrl("  ")).toBeNull()
  })
})

describe("purchased rule", () => {
  const rule = (op: "in" | "not_in", values: string[]) => conditionConfigSchema.parse({ match: "all", rules: [{ field: "purchased", op, values }] })
  it("matches buyers of a product", () => {
    expect(evaluateCondition(rule("in", ["p1"]), { lead: baseLead, clicked: false, purchasedProductIds: ["p1", "p2"] })).toBe(true)
    expect(evaluateCondition(rule("in", ["p3"]), { lead: baseLead, clicked: false, purchasedProductIds: ["p1"] })).toBe(false)
    expect(evaluateCondition(rule("not_in", ["p1"]), { lead: baseLead, clicked: false, purchasedProductIds: [] })).toBe(true)
  })
  it("needs at least one product", () => {
    expect(ruleProblem({ field: "purchased", op: "in", values: [] } as never)).toBeTruthy()
  })
})

describe("after-sales templates", () => {
  it("offers two plans that end", () => {
    const templates = templatesFor("AFTER_SALES")
    expect(templates.map((t) => t.key)).toEqual(["care-180", "thanks-30"])
    for (const template of templates) {
      const schedule = planSchedule(buildPlanGraph(template))
      expect(schedule.days).toBe(template.days)
      expect(schedule.steps.length).toBeGreaterThan(3)
    }
  })
})
