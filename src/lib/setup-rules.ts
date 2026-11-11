/**
 * The "get started" checklist, as pure rules: given a few facts about a workspace, which setup steps are done, which are waiting,
 * and which one to do next. The same answer feeds the dashboard checklist and the gates that stop a feature until what it needs exists.
 */

export type SetupKey = "company" | "team" | "pipeline" | "source" | "email" | "whatsapp" | "template" | "plan" | "test"

/**
 * done: finished. todo: the owner can do it now. blocked: the owner cannot fix it (LeadHub has to).
 * unavailable: not part of the workspace's plan, so it is left out of the progress count.
 */
export type SetupState = "done" | "todo" | "blocked" | "unavailable"

export type SetupFacts = {
  hoursSet: boolean
  teammates: number
  pipelines: number
  pipelineAssignees: number
  autoAssignLeads: boolean
  sources: number
  planHasEmail: boolean
  /** The server can send email at all (set once by whoever runs LeadHub). */
  emailServerReady: boolean
  verifiedSenders: number
  planHasWhatsApp: boolean
  whatsappConnected: number
  /** Connected numbers Meta shows no blocking problem with (or that have not been checked yet). */
  whatsappReady: number
  approvedTemplates: number
  livePlans: number
  leads: number
}

export type SetupItem = {
  key: SetupKey
  title: string
  description: string
  state: SetupState
  href: string
  action: string
  /** Why it is blocked or what is missing, in words the owner can act on. */
  note: string | null
  /** A step that must be done first. While it is not done, this step is shown as waiting. */
  waitingFor: SetupKey | null
}

export type SetupStatus = { items: SetupItem[]; done: number; total: number; percent: number; complete: boolean; next: SetupItem | null }

export function buildSetup(facts: SetupFacts): SetupStatus {
  const whatsappState: SetupState = !facts.planHasWhatsApp ? "unavailable" : facts.whatsappReady > 0 ? "done" : "todo"
  const emailState: SetupState = !facts.planHasEmail ? "unavailable" : !facts.emailServerReady ? "blocked" : facts.verifiedSenders > 0 ? "done" : "todo"
  const pipelineState: SetupState = facts.pipelines === 0 ? "todo" : facts.autoAssignLeads && facts.pipelineAssignees === 0 ? "todo" : "done"

  const items: SetupItem[] = [
    { key: "company", title: "Set your opening hours", description: "Opening hours decide when messages are sent and when a reply is late.", state: facts.hoursSet ? "done" : "todo", href: "/dashboard/settings", action: "Open settings", note: null, waitingFor: null },
    { key: "team", title: "Add your team", description: "Add the telecallers and managers who will work the leads.", state: facts.teammates > 0 ? "done" : "todo", href: "/dashboard/settings/telecallers", action: "Add people", note: null, waitingFor: null },
    {
      key: "pipeline", title: "Set up your pipeline", description: "The stages a lead moves through, and who receives new leads.", state: pipelineState, href: "/dashboard/pipelines", action: facts.pipelines === 0 ? "Create a pipeline" : "Choose who gets new leads",
      note: facts.pipelines > 0 && pipelineState === "todo" ? "New leads have no one to go to yet. Pick the telecallers who receive them." : null, waitingFor: null,
    },
    { key: "source", title: "Connect where leads come from", description: "An ad, a website form or a QR code that sends leads in.", state: facts.sources > 0 ? "done" : "todo", href: "/dashboard/sources", action: "Add a lead source", note: null, waitingFor: facts.pipelines === 0 ? "pipeline" : null },
    {
      key: "email", title: "Verify an email sender", description: "Emails go out from an address you own, confirmed with a code.", state: emailState, href: "/dashboard/email", action: "Set up email",
      note: emailState === "blocked" ? "Email sending is not switched on for your workspace yet. Ask LeadHub support to enable it." : emailState === "unavailable" ? "Email is not part of your plan." : null, waitingFor: null,
    },
    {
      key: "whatsapp", title: "Connect your WhatsApp number", description: "The business number your campaigns and chats use.", state: whatsappState, href: "/dashboard/whatsapp/settings", action: facts.whatsappConnected > 0 ? "See what to fix" : "Connect WhatsApp",
      note: whatsappState === "unavailable" ? "WhatsApp is not part of your plan." : whatsappState === "todo" && facts.whatsappConnected > 0 ? "Meta shows a problem with your number. Open WhatsApp settings to see what to fix." : null, waitingFor: null,
    },
    {
      key: "template", title: "Get a WhatsApp template approved", description: "Meta must approve a message before it can start a chat or go in a campaign.", state: whatsappState === "unavailable" ? "unavailable" : facts.approvedTemplates > 0 ? "done" : "todo",
      href: "/dashboard/whatsapp/templates", action: "Create a template", note: null, waitingFor: whatsappState === "todo" ? "whatsapp" : null,
    },
    {
      key: "plan", title: "Launch a follow-up plan", description: "What is sent to each new lead, day by day.", state: facts.livePlans > 0 ? "done" : "todo", href: "/dashboard/plans", action: "Create a plan", note: null,
      waitingFor: facts.pipelines === 0 ? "pipeline" : whatsappState !== "unavailable" && facts.approvedTemplates === 0 ? "template" : null,
    },
    { key: "test", title: "Send a test lead", description: "Submit your own form and watch the lead arrive with an owner.", state: facts.leads > 0 ? "done" : "todo", href: "/dashboard/leads", action: "Open leads", note: null, waitingFor: facts.sources === 0 ? "source" : null },
  ]

  const counted = items.filter((item) => item.state !== "unavailable")
  const done = counted.filter((item) => item.state === "done").length
  const finished = new Set(items.filter((item) => item.state === "done" || item.state === "unavailable").map((item) => item.key))
  const next = items.find((item) => (item.state === "todo" || item.state === "blocked") && (!item.waitingFor || finished.has(item.waitingFor))) ?? null
  return { items, done, total: counted.length, percent: counted.length ? Math.round((done / counted.length) * 100) : 100, complete: done === counted.length, next }
}

/** The questions a feature asks before it lets someone continue: is this channel or thing ready? */
export type Need = "email" | "whatsapp" | "template" | "pipeline"

/** Where to send someone whose action needs something set up first. Carried back from the server with the refusal. */
export type SetupRedirect = { need: Need; message: string; href: string; action: string }

/** What a journey graph needs before it can go live: a channel for each message step, a pipeline for a stage trigger. */
export function graphNeeds(nodes: { type: string }[]): Need[] {
  const needs = new Set<Need>()
  for (const node of nodes) {
    if (node.type === "action.email") needs.add("email")
    if (node.type === "action.whatsapp") needs.add("whatsapp")
    if (node.type === "trigger.stage") needs.add("pipeline")
  }
  return [...needs]
}

export type NeedAnswer = { ready: true } | { ready: false; need: Need; message: string; href: string; action: string }

export function checkNeed(status: SetupStatus, facts: SetupFacts, need: Need): NeedAnswer {
  const item = status.items.find((candidate) => candidate.key === (need === "pipeline" ? "pipeline" : need))
  if (need === "pipeline") return facts.pipelines > 0 ? { ready: true } : { ready: false, need, message: "Create a pipeline first. Leads need a place to land.", href: "/dashboard/pipelines", action: "Create a pipeline" }
  if (!item) return { ready: true }
  if (item.state === "unavailable") return { ready: false, need, message: item.note ?? "This is not part of your plan.", href: "/dashboard/billing", action: "See your plan" }
  if (item.state === "blocked") return { ready: false, need, message: item.note ?? "This is not switched on yet.", href: item.href, action: "Open" }
  if (item.state === "todo") {
    const message = need === "email" ? "Verify an email sender first. Emails go out from an address you own." : need === "whatsapp" ? (facts.whatsappConnected > 0 ? "Meta shows a problem with your WhatsApp number. Fix it in WhatsApp settings first." : "Connect your WhatsApp number first.") : "Get a WhatsApp template approved first."
    return { ready: false, need, message, href: item.href, action: item.action }
  }
  return { ready: true }
}
