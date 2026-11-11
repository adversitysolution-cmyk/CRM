import { describe, expect, it } from "vitest"
import { chatState, mayUseSeat, tickFor, type ChatInputs } from "@/lib/whatsapp/eligibility"

const now = new Date("2026-10-16T12:00:00Z")
const ok: ChatInputs = { planHasWhatsApp: true, stageAllowsWhatsApp: true, hasAccount: true, accountStatus: "CONNECTED", hasPhone: true, contact: null, now }
const contact = (over: Partial<NonNullable<ChatInputs["contact"]>> = {}) => ({ notOnWhatsAppAt: null, blockedAt: null, optOutAt: null, lastInboundAt: null, ...over })

describe("chatState", () => {
  it("only allows a template when they have never written", () => {
    const state = chatState(ok)
    expect(state.mode).toBe("template")
    expect(state.reason).toMatch(/not written/)
  })
  it("allows normal messages for 24 hours after they wrote, and says when that ends", () => {
    const state = chatState({ ...ok, contact: contact({ lastInboundAt: new Date("2026-10-16T08:00:00Z") }) })
    expect(state.mode).toBe("text")
    expect(state.windowEndsAt?.toISOString()).toBe("2026-10-17T08:00:00.000Z")
  })
  it("goes back to templates once the window has closed", () => {
    const state = chatState({ ...ok, contact: contact({ lastInboundAt: new Date("2026-10-15T11:00:00Z") }) })
    expect(state.mode).toBe("template")
    expect(state.reason).toMatch(/24 hours/)
  })
  it.each([
    ["plan", { planHasWhatsApp: false }, /plan/],
    ["stage", { stageAllowsWhatsApp: false }, /stage/],
    ["no number connected", { hasAccount: false, accountStatus: null }, /not connected/],
    ["paused", { accountStatus: "PAUSED" as const }, /paused/],
    ["connection broken", { accountStatus: "ERROR" as const }, /needs attention/],
    ["no phone", { hasPhone: false }, /no phone/],
  ])("is off when %s", (_name, override, reason) => {
    const state = chatState({ ...ok, ...override })
    expect(state.mode).toBe("off")
    expect(state.reason).toMatch(reason)
  })
  it("is off for a blocked number, a number not on WhatsApp, and someone who opted out", () => {
    expect(chatState({ ...ok, contact: contact({ blockedAt: now }) }).reason).toMatch(/blocked/)
    expect(chatState({ ...ok, contact: contact({ notOnWhatsAppAt: now }) }).reason).toMatch(/not on WhatsApp/)
    expect(chatState({ ...ok, contact: contact({ optOutAt: now }) }).reason).toMatch(/not to be messaged/)
  })
  it("checks the plan before anything else", () => {
    expect(chatState({ ...ok, planHasWhatsApp: false, hasAccount: false, accountStatus: null, hasPhone: false }).reason).toMatch(/plan/)
  })
})

describe("tickFor", () => {
  it("maps each status to its marks", () => {
    expect(tickFor("SENT")).toEqual({ ticks: 1, read: false, failed: false })
    expect(tickFor("DELIVERED")).toEqual({ ticks: 2, read: false, failed: false })
    expect(tickFor("READ")).toEqual({ ticks: 2, read: true, failed: false })
    expect(tickFor("FAILED").failed).toBe(true)
    expect(tickFor("QUEUED").ticks).toBe(0)
  })
})

describe("mayUseSeat", () => {
  it("has no limit when the plan sets none", () => expect(mayUseSeat(["a", "b", "c"], "d", null)).toBe(true))
  it("lets a person who already chats keep chatting", () => expect(mayUseSeat(["a", "b"], "a", 2)).toBe(true))
  it("blocks a new person once the seats are used", () => {
    expect(mayUseSeat(["a", "b"], "c", 2)).toBe(false)
    expect(mayUseSeat(["a", "a", "b"], "c", 3)).toBe(true)
    expect(mayUseSeat([], "a", 0)).toBe(false)
  })
})

describe("call before WhatsApp", () => {
  const rule = (spokeToThem: boolean) => ({ callRule: { required: true, spokeToThem } })
  it("holds back the first message until a call has reached them, and says what to do", () => {
    const state = chatState({ ...ok, ...rule(false) })
    expect(state.mode).toBe("off")
    expect(state.reason).toMatch(/call this person first/i)
  })
  it("opens the usual template start once a call has reached them", () => {
    expect(chatState({ ...ok, ...rule(true) }).mode).toBe("template")
  })
  it("never holds back a reply to someone who wrote first", () => {
    expect(chatState({ ...ok, ...rule(false), contact: contact({ lastInboundAt: new Date("2026-10-16T08:00:00Z") }) }).mode).toBe("text")
  })
  it("does nothing when the company has no such rule", () => {
    expect(chatState({ ...ok, callRule: { required: false, spokeToThem: false } }).mode).toBe("template")
  })
})
