import { describe, expect, it } from "vitest"
import { canSend, chooseNumber, roleProblems, type RoutableNumber } from "@/lib/whatsapp/routing"

const n = (id: string, role: RoutableNumber["role"], extra: Partial<RoutableNumber> = {}): RoutableNumber => ({ id, role, status: "CONNECTED", checkOk: true, connectedAt: new Date(`2026-01-0${id.length}`), ...extra })
const camp = n("c", "CAMPAIGNS"), sup = n("ss", "SUPPORT"), both = n("bbb", "BOTH"), backup = n("bbbb", "BACKUP")

describe("choosing a number", () => {
  it("sends campaigns from the campaign number and chats from the support number", () => {
    expect(chooseNumber([camp, sup], "CAMPAIGN")?.number.id).toBe("c")
    expect(chooseNumber([camp, sup], "SUPPORT")?.number.id).toBe("ss")
  })
  it("replies from the number the customer last wrote to, even if it is the campaign number", () => {
    const choice = chooseNumber([camp, sup], "SUPPORT", "c")
    expect(choice?.number.id).toBe("c")
    expect(choice?.reason).toBe("last_chat")
  })
  it("does not follow the last chat for campaigns", () => {
    expect(chooseNumber([camp, sup], "CAMPAIGN", "ss")?.number.id).toBe("c")
  })
  it("ignores the last chat when that number cannot send any more", () => {
    expect(chooseNumber([n("c", "CAMPAIGNS", { status: "PAUSED" }), sup], "SUPPORT", "c")?.number.id).toBe("ss")
  })
  it("uses a shared number when no number has the role, preferring a dedicated one when it exists", () => {
    expect(chooseNumber([both], "CAMPAIGN")?.reason).toBe("shared")
    expect(chooseNumber([both, camp], "CAMPAIGN")?.number.id).toBe("c")
  })
  it("falls back to the backup only when nothing else can send", () => {
    expect(chooseNumber([backup, camp], "SUPPORT")?.reason).toBe("backup")
    expect(chooseNumber([backup, sup], "SUPPORT")?.number.id).toBe("ss")
    expect(chooseNumber([backup, n("c", "CAMPAIGNS", { status: "ERROR" })], "CAMPAIGN")?.number.id).toBe("bbbb")
  })
  it("returns nothing when no number can send", () => {
    expect(chooseNumber([], "CAMPAIGN")).toBeNull()
    expect(chooseNumber([n("c", "BOTH", { checkOk: false })], "SUPPORT")).toBeNull()
  })
  it("takes the oldest number when several share a role", () => {
    expect(chooseNumber([n("sss", "SUPPORT"), n("s", "SUPPORT")], "SUPPORT")?.number.id).toBe("s")
  })
})

describe("number set-up problems", () => {
  it("is fine with one shared number, or one of each", () => {
    expect(roleProblems([both])).toEqual([])
    expect(roleProblems([camp, sup])).toEqual([])
  })
  it("says what is missing", () => {
    expect(roleProblems([camp])).toHaveLength(1)
    expect(roleProblems([camp])[0]).toMatch(/support/i)
    expect(roleProblems([camp, n("x", "CAMPAIGNS", { status: "DISCONNECTED" })]).length).toBe(1)
  })
  it("treats a broken connection as unable to send", () => {
    expect(canSend({ status: "CONNECTED", checkOk: false })).toBe(false)
    expect(canSend({ status: "CONNECTED", checkOk: null })).toBe(true)
  })
})

describe("numbers that belong to a team member", () => {
  const priya = n("p", "SUPPORT", { assignedToId: "priya" })
  const ravi = n("pp", "SUPPORT", { assignedToId: "ravi" })
  const shared = n("sss", "SUPPORT")
  it("uses the owner's own number for their lead", () => {
    const choice = chooseNumber([shared, priya, ravi], "SUPPORT", null, "ravi")
    expect(choice?.number.id).toBe("pp")
    expect(choice?.reason).toBe("assigned")
  })
  it("still replies from the number the customer wrote to, even when it is someone else's", () => {
    expect(chooseNumber([shared, priya, ravi], "SUPPORT", "p", "ravi")?.number.id).toBe("p")
  })
  it("uses the shared number for a person with no number of their own, not a colleague's", () => {
    expect(chooseNumber([shared, priya, ravi], "SUPPORT", null, "arjun")?.number.id).toBe("sss")
    expect(chooseNumber([shared, priya], "SUPPORT")?.number.id).toBe("sss")
  })
  it("falls back to a colleague's number only when nothing shared can send", () => {
    expect(chooseNumber([priya, ravi], "SUPPORT", null, "arjun")?.reason).toBe("role")
  })
  it("never sends campaigns from a personal number", () => {
    expect(chooseNumber([priya, ravi], "CAMPAIGN")).toBeNull()
    expect(chooseNumber([n("both", "BOTH", { assignedToId: "x" }), camp], "CAMPAIGN")?.number.id).toBe("c")
  })
  it("uses the shared number when the owner's own number cannot send", () => {
    const paused = n("p", "SUPPORT", { assignedToId: "priya", status: "PAUSED" })
    expect(chooseNumber([paused, shared], "SUPPORT", null, "priya")?.number.id).toBe("sss")
  })
  it("does not count personal numbers as able to send campaigns when checking the set-up", () => {
    expect(roleProblems([priya, ravi]).join(" ")).toMatch(/campaigns/i)
    expect(roleProblems([camp, priya])).toEqual([])
  })
})
