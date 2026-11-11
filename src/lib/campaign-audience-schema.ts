import { z } from "zod"

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}, "Enter a valid date").optional()
export const audienceSchema = z.object({
  mode: z.enum(["ALL", "FILTERED", "MANUAL"]),
  sourceIds: z.array(z.string().min(1)).max(50).default([]),
  stages: z.array(z.enum(["NEW", "ATTEMPTED", "CONTACTED", "FOLLOW_UP", "CONVERTED", "NOT_INTERESTED", "LOST"])).max(7).default([]),
  /** Only people a journey flagged as keen. "very": Very interested. "any": Interested or Very interested. Left out: everyone. */
  interest: z.enum(["any", "very"]).optional(),
  from: day,
  to: day,
  leadIds: z.array(z.string().min(1)).max(500).default([]),
  /** Optional cap: send to at most this many people (newest leads first). */
  limit: z.number().int().min(1).max(10000).optional(),
}).refine((value) => !value.from || !value.to || value.from <= value.to, { message: "The end date must follow the start date" })

export type AudienceSelection = z.infer<typeof audienceSchema>
export const emptyAudience: AudienceSelection = { mode: "ALL", sourceIds: [], stages: [], leadIds: [] }
