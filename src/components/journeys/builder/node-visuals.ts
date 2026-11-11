import { Bell, Flame, PhoneCall, Clock, Flag, Mail, MessageCircle, MessageSquare, MousePointerClick, Play, FilePlus2, UserPlus, GitBranch, ArrowRightToLine, type LucideIcon } from "lucide-react"
import type { NodeCategory } from "@/lib/journeys/graph"
import type { BuilderLookups } from "@/components/journeys/builder/lookups"
import { conditionConfigSchema } from "@/lib/journeys/conditions"

export const NODE_ICONS: Record<string, LucideIcon> = {
  "trigger.leads": Play,
  "trigger.new_lead": UserPlus,
  "trigger.form": FilePlus2,
  "trigger.stage": ArrowRightToLine,
  "action.email": Mail,
  "action.follow_up": Bell,
  "action.call_task": PhoneCall,
  "action.mark_interest": Flame,
  "action.end": Flag,
  "action.whatsapp": MessageCircle,
  "action.sms": MessageSquare,
  "rule.wait": Clock,
  "rule.wait_click": MousePointerClick,
  "rule.condition": GitBranch,
}

export const CATEGORY_STYLE: Record<NodeCategory, { chip: string; ring: string; label: string }> = {
  trigger: { chip: "bg-amber-100 text-amber-800", ring: "border-amber-300", label: "Trigger" },
  action: { chip: "bg-emerald-100 text-emerald-800", ring: "border-emerald-300", label: "Action" },
  rule: { chip: "bg-violet-100 text-violet-800", ring: "border-violet-300", label: "Rule" },
}

export function summarize(type: string, config: Record<string, unknown>, lookups?: BuilderLookups): string {
  const wait = () => `${config.amount ?? "?"} ${config.unit ?? ""}`.trim()
  switch (type) {
    case "trigger.leads": return "Leads are chosen at launch"
    case "trigger.form": {
      const name = lookups?.forms.find((form) => form.id === config.formId)?.name
      return config.formId ? (name ? `When “${name}” is submitted` : "When the chosen form is submitted") : "When any form is submitted"
    }
    case "trigger.new_lead": {
      const ids = Array.isArray(config.sourceIds) ? config.sourceIds : []
      const pipeline = lookups?.pipelines.find((item) => item.id === config.pipelineId)?.name
      const where = ids.length ? (ids.length === 1 ? `from ${lookups?.sources.find((source) => source.id === ids[0])?.name ?? "1 source"}` : `from ${ids.length} sources`) : "from any source"
      return `New leads ${where}${pipeline ? ` · ${pipeline}` : ""}`
    }
    case "trigger.stage": {
      const stage = lookups?.stages.find((item) => item.id === config.stageId)
      return stage ? `When a lead enters “${stage.name}”` : "Choose a stage"
    }
    case "rule.condition": {
      const parsed = conditionConfigSchema.safeParse(config)
      if (!parsed.success || !parsed.data.rules.length) return "Add a rule"
      const count = parsed.data.rules.length
      return `${count} rule${count === 1 ? "" : "s"} · ${parsed.data.match === "all" ? "all must match" : "any can match"}`
    }
    case "action.email": return typeof config.subject === "string" && config.subject ? config.subject : "Email content set up next"
    case "action.whatsapp": {
      const template = lookups?.whatsapp.templates.find((item) => item.id === config.templateId)
      return template ? `Template “${template.name}”` : config.templateId ? "Template no longer available" : "Choose a template"
    }
    case "action.call_task": return `${typeof config.note === "string" && config.note ? config.note : "Call the lead"} · within ${config.dueInHours ?? 4} h`
    case "action.follow_up": return "Owner is notified, lead flagged"
    case "action.mark_interest": return `${config.level === "INTERESTED" ? "Interested" : "Very interested"}${config.push === false ? "" : " · to a telecaller"}`
    case "action.end": return "Lead leaves the journey"
    case "rule.wait": return `Wait ${wait()}`
    case "rule.wait_click": return `Up to ${wait()} for ${Number(config.minClicks) > 1 ? `${config.minClicks} clicks` : "a click"}`
    default: return ""
  }
}
