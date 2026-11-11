import { z } from "zod"

/** What a stage means: open work, a win, or a loss. The first stage of a template is always where new leads start. */
export type TemplateStageKind = "OPEN" | "WON" | "LOST"
export type TemplateStage = { name: string; color: string; kind: TemplateStageKind }
export type PipelineTemplateDef = { id: string; builtIn: boolean; name: string; description: string; stages: TemplateStage[] }

export const STAGE_PALETTE = ["#6B7280", "#2563EB", "#7C3AED", "#D97706", "#0891B2", "#DB2777", "#059669", "#DC2626"] as const
const GREY = STAGE_PALETTE[0], BLUE = STAGE_PALETTE[1], PURPLE = STAGE_PALETTE[2], AMBER = STAGE_PALETTE[3], TEAL = STAGE_PALETTE[4], GREEN = STAGE_PALETTE[6], RED = STAGE_PALETTE[7]

const stage = (name: string, color: string, kind: TemplateStageKind = "OPEN"): TemplateStage => ({ name, color, kind })

/** Ready-made funnels. Anyone building a pipeline can start from one, then rename and change every stage. */
export const BUILT_IN_TEMPLATES: PipelineTemplateDef[] = [
  {
    id: "builtin:sales", builtIn: true, name: "Sales funnel",
    description: "A classic path from first enquiry to a signed deal. A good starting point for most businesses.",
    stages: [stage("New enquiry", GREY), stage("Contacted", BLUE), stage("Qualified", PURPLE), stage("Proposal sent", AMBER), stage("Negotiation", TEAL), stage("Won", GREEN, "WON"), stage("Lost", RED, "LOST")],
  },
  {
    id: "builtin:education", builtIn: true, name: "Education admissions",
    description: "For schools, colleges and training centres taking students from enquiry to enrolment.",
    stages: [stage("Enquiry", GREY), stage("Counselling done", BLUE), stage("Application started", PURPLE), stage("Documents received", AMBER), stage("Fee paid", TEAL), stage("Enrolled", GREEN, "WON"), stage("Not joining", RED, "LOST")],
  },
  {
    id: "builtin:real-estate", builtIn: true, name: "Real estate",
    description: "From a property enquiry through site visits and negotiation to a booking.",
    stages: [stage("New enquiry", GREY), stage("Site visit booked", BLUE), stage("Site visit done", PURPLE), stage("Negotiation", AMBER), stage("Booking done", GREEN, "WON"), stage("Not interested", RED, "LOST")],
  },
  {
    id: "builtin:clinic", builtIn: true, name: "Clinic or healthcare",
    description: "Turns enquiries into appointments, consultations and treatment plans.",
    stages: [stage("Enquiry", GREY), stage("Appointment booked", BLUE), stage("Consultation done", PURPLE), stage("Treatment planned", AMBER), stage("Treatment started", GREEN, "WON"), stage("Not proceeding", RED, "LOST")],
  },
  {
    id: "builtin:services", builtIn: true, name: "Agency or services",
    description: "For agencies and consultants who run discovery calls and send proposals.",
    stages: [stage("New lead", GREY), stage("Discovery call", BLUE), stage("Proposal sent", PURPLE), stage("Contract sent", AMBER), stage("Won", GREEN, "WON"), stage("Lost", RED, "LOST")],
  },
  {
    id: "builtin:recruitment", builtIn: true, name: "Recruitment",
    description: "Follows a candidate from application to joining.",
    stages: [stage("Applied", GREY), stage("Screening", BLUE), stage("Interview", PURPLE), stage("Offer made", AMBER), stage("Joined", GREEN, "WON"), stage("Rejected", RED, "LOST")],
  },
]

export const TEMPLATE_LIMITS = { minStages: 2, maxStages: 20, maxCustomTemplates: 50 } as const

export const templateStageSchema = z.object({
  name: z.string().trim().min(1, "Every stage needs a name").max(60),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  kind: z.enum(["OPEN", "WON", "LOST"]),
})

/** Checks a list of stages typed in by a person, and says in plain words what to fix. */
export const templateStagesSchema = z.array(templateStageSchema)
  .min(TEMPLATE_LIMITS.minStages, `Add at least ${TEMPLATE_LIMITS.minStages} stages`)
  .max(TEMPLATE_LIMITS.maxStages, `Use at most ${TEMPLATE_LIMITS.maxStages} stages`)
  .superRefine((stages, context) => {
    if (stages[0]?.kind !== "OPEN") context.addIssue({ code: "custom", message: "The first stage is where new leads start, so it cannot be a Won or Lost stage" })
    const seen = new Set<string>()
    for (const item of stages) {
      const key = item.name.trim().toLowerCase()
      if (seen.has(key)) context.addIssue({ code: "custom", message: `Two stages are called “${item.name}”. Give each stage its own name` })
      seen.add(key)
    }
  })

export const templateDetailsSchema = z.object({
  name: z.string().trim().min(2, "Give the template a name").max(60),
  description: z.string().trim().max(240).default(""),
})

export function findBuiltInTemplate(id: string) {
  return BUILT_IN_TEMPLATES.find((template) => template.id === id) ?? null
}
