import { describe, expect, it } from "vitest"
import { barrierLabel, blanksLeft, chooseChannel, fillAlertTokens, isWorthTellingAbout, parseAlertWhatsApp, priceDropPercent, resolveAlertValues, whatsappReach, type AlertContext } from "@/lib/stock-alert-whatsapp"
import type { TemplateVariable } from "@/lib/whatsapp/templates"

const context: AlertContext = { name: "Asha Kumar", company: "TechNest", product: "Lenovo IdeaPad Slim 3", version: "16 GB / 512 GB", price: "₹52,990", oldPrice: "₹58,990", link: "https://crm.example.com/p/abc" }
const variables: TemplateVariable[] = [
  { index: 1, label: "First name", example: "Asha", source: "FIRST_NAME" },
  { index: 2, label: "Product", example: "Laptop", source: "NONE" },
  { index: 3, label: "Link", example: "https://x", source: "NONE" },
]

describe("alert messages", () => {
  it("fills every token", () => {
    expect(fillAlertTokens("Hi {first_name}! {product} ({version}) is {price}, was {old_price}. {link}", context)).toBe("Hi Asha! Lenovo IdeaPad Slim 3 (16 GB / 512 GB) is ₹52,990, was ₹58,990. https://crm.example.com/p/abc")
  })
  it("uses 'there' for an unknown name and the product when there is no version", () => {
    expect(fillAlertTokens("Hi {first_name}, {version}", { ...context, name: null, version: "" })).toBe("Hi there, Lenovo IdeaPad Slim 3")
  })
  it("fills the blanks of a template: what the owner wrote, or what the blank fills by itself", () => {
    expect(resolveAlertValues(variables, { templateId: "t", values: { "2": "{product} ({version})", "3": "{link}" } }, context)).toEqual({ 1: "Asha", 2: "Lenovo IdeaPad Slim 3 (16 GB / 512 GB)", 3: "https://crm.example.com/p/abc" })
  })
  it("leaves a blank empty when nothing fills it, so the send is refused", () => {
    expect(resolveAlertValues(variables, { templateId: "t" }, context)[2]).toBe("")
    expect(resolveAlertValues(variables, { templateId: "t", values: { "3": "{link}" } }, { ...context, link: null })[3]).toBe("")
  })
  it("lists the blanks still to fill in when setting up", () => {
    expect(blanksLeft(variables, { templateId: "t", values: { "2": "x" } }).map((v) => v.index)).toEqual([3])
  })
  it("treats stored junk as not set up", () => {
    expect(parseAlertWhatsApp({ restock: { templateId: 5 } })).toEqual({})
    expect(parseAlertWhatsApp(null)).toEqual({})
    expect(parseAlertWhatsApp({ restock: { templateId: "t1" } })).toEqual({ restock: { templateId: "t1" } })
  })
})

describe("who may be messaged on WhatsApp", () => {
  const base = { blockedAt: null, optOutAt: null, notOnWhatsAppAt: null, optInAt: null, lastInboundAt: null }
  const now = new Date()
  it("needs agreement, or that they wrote to us", () => {
    expect(whatsappReach(null).ok).toBe(false)
    expect(whatsappReach(base).ok).toBe(false)
    expect(whatsappReach({ ...base, optInAt: now }).ok).toBe(true)
    expect(whatsappReach({ ...base, lastInboundAt: now }).ok).toBe(true)
  })
  it("never when blocked, opted out, or not on WhatsApp, even if they once agreed", () => {
    expect(whatsappReach({ ...base, optInAt: now, blockedAt: now })).toEqual({ ok: false, reason: "Blocked on WhatsApp" })
    expect(whatsappReach({ ...base, optInAt: now, optOutAt: now })).toEqual({ ok: false, reason: "Opted out of WhatsApp" })
    expect(whatsappReach({ ...base, optInAt: now, notOnWhatsAppAt: now })).toEqual({ ok: false, reason: "Not on WhatsApp" })
  })
  it("prefers WhatsApp, falls back to email, and says when there is no way", () => {
    expect(chooseChannel({ whatsapp: true, email: true })).toBe("WHATSAPP")
    expect(chooseChannel({ whatsapp: false, email: true })).toBe("EMAIL")
    expect(chooseChannel({ whatsapp: false, email: false })).toBeNull()
  })
})

describe("price drops", () => {
  it("works out the drop and ignores rises, equal prices and unknown prices", () => {
    expect(priceDropPercent(58990, 52990)).toBe(10.2)
    expect(priceDropPercent(100, 100)).toBeNull()
    expect(priceDropPercent(100, 120)).toBeNull()
    expect(priceDropPercent(null, 50)).toBeNull()
    expect(priceDropPercent(0, 50)).toBeNull()
  })
  it("only tells people about a real drop", () => {
    expect(isWorthTellingAbout(1000, 960)).toBe(true) // 4%
    expect(isWorthTellingAbout(1000, 980)).toBe(false) // 2%
    expect(isWorthTellingAbout(1000, 970)).toBe(true) // exactly 3%
  })
})

describe("what is holding people back", () => {
  it("has plain labels and ignores unknown keys", () => {
    expect(barrierLabel("PRICE")).toBe("Price is too high")
    expect(barrierLabel("nonsense")).toBeNull()
    expect(barrierLabel(null)).toBeNull()
  })
})

import { describePlanMatch, planMatches } from "@/lib/journeys/conditions"

describe("a plan or step that reacts to what is holding someone back", () => {
  const lead = (barrier: string | null) => ({ lead: { stageId: null, sourceId: null, pipelineId: null, barrier, assignedToId: null, phone: null, email: null, value: null, data: {} }, clicked: false })
  const rule = { match: "all", rules: [{ field: "barrier", op: "in", values: ["PRICE", "COMPARING"] }] }
  it("matches the reasons chosen", () => {
    expect(planMatches(rule, lead("PRICE"))).toBe(true)
    expect(planMatches(rule, lead("TRUST"))).toBe(false)
    expect(planMatches(rule, lead(null))).toBe(false)
  })
  it("matches the opposite", () => {
    const not = { match: "all", rules: [{ field: "barrier", op: "not_in", values: ["PRICE"] }] }
    expect(planMatches(not, lead("TRUST"))).toBe(true)
    expect(planMatches(not, lead(null))).toBe(true)
    expect(planMatches(not, lead("PRICE"))).toBe(false)
  })
  it("describes the rule in words", () => {
    expect(describePlanMatch(rule)).toBe("Holding back because of price is too high or comparing options")
  })
})
