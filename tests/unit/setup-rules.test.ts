import { describe, expect, it } from "vitest"
import { buildSetup, checkNeed, graphNeeds, type SetupFacts } from "@/lib/setup-rules"

const empty: SetupFacts = { hoursSet: false, teammates: 0, pipelines: 0, pipelineAssignees: 0, autoAssignLeads: true, sources: 0, planHasEmail: true, emailServerReady: true, verifiedSenders: 0, planHasWhatsApp: true, whatsappConnected: 0, whatsappReady: 0, approvedTemplates: 0, livePlans: 0, leads: 0 }
const full: SetupFacts = { hoursSet: true, teammates: 2, pipelines: 1, pipelineAssignees: 2, autoAssignLeads: true, sources: 1, planHasEmail: true, emailServerReady: true, verifiedSenders: 1, planHasWhatsApp: true, whatsappConnected: 1, whatsappReady: 1, approvedTemplates: 2, livePlans: 1, leads: 5 }
const state = (facts: SetupFacts, key: string) => buildSetup(facts).items.find((item) => item.key === key)!

describe("the setup checklist", () => {
  it("starts with nothing done and points at the first step", () => {
    const status = buildSetup(empty)
    expect(status.done).toBe(0)
    expect(status.complete).toBe(false)
    expect(status.next?.key).toBe("company")
  })
  it("is complete when everything is in place", () => {
    const status = buildSetup(full)
    expect(status.complete).toBe(true)
    expect(status.percent).toBe(100)
    expect(status.next).toBeNull()
  })
  it("wants someone to receive new leads before calling the pipeline done", () => {
    expect(state({ ...full, pipelineAssignees: 0 }, "pipeline").state).toBe("todo")
    expect(state({ ...full, pipelineAssignees: 0, autoAssignLeads: false }, "pipeline").state).toBe("done")
    expect(state({ ...full, pipelines: 0 }, "pipeline").state).toBe("todo")
  })
  it("cannot be fixed by the owner when the server cannot send email", () => {
    const item = state({ ...full, emailServerReady: false }, "email")
    expect(item.state).toBe("blocked")
    expect(item.note).toMatch(/LeadHub support/)
  })
  it("needs a verified sender once email can be sent", () => {
    expect(state({ ...full, verifiedSenders: 0 }, "email").state).toBe("todo")
  })
  it("leaves out what the plan does not include, and does not count it", () => {
    const status = buildSetup({ ...full, planHasWhatsApp: false, whatsappConnected: 0, whatsappReady: 0, approvedTemplates: 0 })
    expect(state({ ...full, planHasWhatsApp: false }, "whatsapp").state).toBe("unavailable")
    expect(state({ ...full, planHasWhatsApp: false }, "template").state).toBe("unavailable")
    expect(status.total).toBe(7)
    expect(status.complete).toBe(true)
  })
  it("makes a template wait for WhatsApp, and a plan wait for a template", () => {
    expect(state({ ...full, whatsappConnected: 0, whatsappReady: 0, approvedTemplates: 0 }, "template").waitingFor).toBe("whatsapp")
    expect(state({ ...full, approvedTemplates: 0, livePlans: 0 }, "plan").waitingFor).toBe("template")
  })
  it("does not call WhatsApp done while Meta shows a blocking problem with the number", () => {
    const item = state({ ...full, whatsappReady: 0 }, "whatsapp")
    expect(item.state).toBe("todo")
    expect(item.note).toMatch(/problem with your number/)
    expect(item.action).toBe("See what to fix")
  })
  it("never suggests a step whose prerequisite is not done", () => {
    const status = buildSetup({ ...full, whatsappConnected: 0, whatsappReady: 0, approvedTemplates: 0, livePlans: 0, leads: 0, sources: 1 })
    expect(status.next?.key).toBe("whatsapp")
    const afterWhatsApp = buildSetup({ ...full, approvedTemplates: 0, livePlans: 0, leads: 0 })
    expect(afterWhatsApp.next?.key).toBe("template")
  })
})

describe("the questions a feature asks", () => {
  const ask = (facts: SetupFacts, need: "email" | "whatsapp" | "template" | "pipeline") => checkNeed(buildSetup(facts), facts, need)
  it("is ready when set up", () => {
    for (const need of ["email", "whatsapp", "template", "pipeline"] as const) expect(ask(full, need).ready).toBe(true)
  })
  it("sends the owner to the right page when it is not", () => {
    const email = ask({ ...full, verifiedSenders: 0 }, "email")
    expect(email).toMatchObject({ ready: false, href: "/dashboard/email" })
    const whatsapp = ask({ ...full, whatsappConnected: 0, whatsappReady: 0 }, "whatsapp")
    expect(whatsapp).toMatchObject({ ready: false, href: "/dashboard/whatsapp/settings" })
    const template = ask({ ...full, approvedTemplates: 0 }, "template")
    expect(template).toMatchObject({ ready: false, href: "/dashboard/whatsapp/templates" })
    const pipeline = ask({ ...full, pipelines: 0 }, "pipeline")
    expect(pipeline).toMatchObject({ ready: false, href: "/dashboard/pipelines" })
  })
  it("says so when the plan does not include it, instead of sending the owner round in circles", () => {
    const answer = ask({ ...full, planHasWhatsApp: false }, "whatsapp")
    expect(answer).toMatchObject({ ready: false, href: "/dashboard/billing" })
  })
  it("explains a blocked email server instead of offering a button that cannot work", () => {
    const answer = ask({ ...full, emailServerReady: false }, "email")
    expect(answer.ready).toBe(false)
    if (!answer.ready) expect(answer.message).toMatch(/not switched on/)
  })
})

describe("what a journey graph needs", () => {
  it("lists the channel behind each message step and the pipeline behind a stage trigger, once each", () => {
    const needs = graphNeeds([{ type: "trigger.stage" }, { type: "action.email" }, { type: "action.email" }, { type: "action.whatsapp" }, { type: "wait" }])
    expect(needs.sort()).toEqual(["email", "pipeline", "whatsapp"])
  })
  it("needs nothing for a graph of waits and tasks", () => {
    expect(graphNeeds([{ type: "wait" }, { type: "action.task" }])).toEqual([])
  })
})
