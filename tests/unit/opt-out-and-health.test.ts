import { describe, expect, it } from "vitest"
import { classifyReply, normaliseReply } from "@/lib/whatsapp/opt-out-rules"
import { assessHealth } from "@/lib/whatsapp/number-health"

describe("reading STOP and START", () => {
  it.each(["STOP", "stop", "Stop.", "  stop!!  ", "Stop please", "UNSUBSCRIBE", "Opt out", "cancel", "band karo", "Message band karo 🙏", "stop promotions", "रोको"])("treats %j as stop", (text) => {
    expect(classifyReply(text)).toBe("stop")
  })
  it.each(["START", "start.", "Subscribe", "unstop"])("treats %j as start", (text) => {
    expect(classifyReply(text)).toBe("start")
  })
  it.each(["Don't stop the delivery", "Please stop by tomorrow", "when does the sale end", "I want to cancel my order #123", "Stop calling me at night, message instead", "", "👍", "Yes"])("leaves %j alone", (text) => {
    expect(classifyReply(text)).toBeNull()
  })
  it("ignores empty, missing and very long text", () => {
    expect(classifyReply(null)).toBeNull()
    expect(classifyReply(undefined)).toBeNull()
    expect(classifyReply("stop ".repeat(30))).toBeNull()
  })
  it("normalises punctuation and filler", () => {
    expect(normaliseReply("Stop, PLEASE!")).toBe("stop")
  })
})

const base = { quality: "GREEN", marketingSent7d: 100, optOuts7d: 0, sent7d: 200, failed7d: 0, recentEvent: null as null }

describe("number health", () => {
  it("is good when nothing is wrong", () => {
    expect(assessHealth(base).level).toBe("good")
  })
  it("protects the number when Meta says red", () => {
    const health = assessHealth({ ...base, quality: "RED" })
    expect(health.level).toBe("protect")
    expect(health.advice.length).toBeGreaterThan(0)
  })
  it("watches on yellow or a recent flag", () => {
    expect(assessHealth({ ...base, quality: "YELLOW" }).level).toBe("watch")
    expect(assessHealth({ ...base, recentEvent: "FLAGGED" }).level).toBe("watch")
    expect(assessHealth({ ...base, recentEvent: "OTHER" }).level).toBe("good")
  })
  it("reacts to many people replying STOP, but only with enough messages to judge", () => {
    expect(assessHealth({ ...base, optOuts7d: 2 }).level).toBe("watch")
    expect(assessHealth({ ...base, optOuts7d: 4 }).level).toBe("protect")
    expect(assessHealth({ ...base, marketingSent7d: 5, optOuts7d: 3 }).level).toBe("good")
  })
  it("reacts to many messages failing", () => {
    expect(assessHealth({ ...base, failed7d: 30 }).level).toBe("watch")
    expect(assessHealth({ ...base, failed7d: 60 }).level).toBe("protect")
    expect(assessHealth({ ...base, sent7d: 10, failed7d: 8 }).level).toBe("good")
  })
  it("takes the worst of the signals", () => {
    expect(assessHealth({ ...base, quality: "YELLOW", optOuts7d: 4 }).level).toBe("protect")
  })
})
