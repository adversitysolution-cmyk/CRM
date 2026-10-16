"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { requireOrg } from "@/lib/auth"
import { buildLeadWhere } from "@/lib/queries/leads"
import { moveLeadStage, StageMoveError } from "@/lib/move-lead-stage"
import { dispatchStageEntryAutomations } from "@/lib/automation-dispatch"
import type { ActionResult } from "@/actions/auth"
import { WAITING_NOTICE_COOKIE as DISMISS_COOKIE } from "@/lib/waiting-notice"

/** One call handles this many leads, so a request never runs for minutes. The screen simply calls again for the rest. */
const BATCH = 200

const filtersSchema = z.object({
  q: z.string().trim().max(120).optional(),
  source: z.string().max(64).optional(),
  health: z.enum(["HOT", "WARM", "COLD", "STALE"]).optional(),
  followUp: z.boolean().optional(),
  from: z.string().max(40).optional(),
  to: z.string().max(40).optional(),
  product: z.string().max(64).optional(),
  custom: z.object({ key: z.string().max(64), type: z.enum(["TEXT", "NUMBER", "DATE", "SELECT", "MULTI_SELECT"]), value: z.string().max(500) }).optional(),
})

const inputSchema = z.object({
  pipelineId: z.string().min(1),
  /** The stage to start in. Defaults to the pipeline's first stage. */
  stageId: z.string().min(1).optional(),
  scope: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("ids"), ids: z.array(z.string().min(1)).min(1).max(BATCH) }),
    z.object({ kind: z.literal("waiting"), filters: filtersSchema }),
  ]),
})

export type PushLeadsResult = { pushed: number; skipped: number; failed: number; remaining: number; firstError: string | null }

/**
 * Adds leads that are waiting outside every pipeline to a pipeline the owner or an admin chose.
 * Leads already in a pipeline are left alone. Each lead goes through the normal stage-entry path, so
 * hand-offs, assignments and automations behave exactly as if the lead had been moved there by hand.
 */
export async function pushLeadsToPipeline(raw: z.input<typeof inputSchema>): Promise<ActionResult<PushLeadsResult>> {
  const { organization, user, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") return { ok: false, message: "Only owners and admins can add leads to a pipeline" }
  const parsed = inputSchema.safeParse(raw)
  if (!parsed.success) return { ok: false, message: "Choose a pipeline and at least one lead" }
  const { pipelineId, stageId, scope } = parsed.data

  const stage = await prisma.pipelineStage.findFirst({
    where: stageId
      ? { id: stageId, pipelineId, pipeline: { organizationId: organization.id } }
      : { pipelineId, isEntryStage: true, pipeline: { organizationId: organization.id } },
    select: { id: true, name: true, pipeline: { select: { name: true } } },
  })
  if (!stage) return { ok: false, message: "That pipeline has no starting stage. Add a stage to it first" }

  // Only leads that are still waiting; anything already in a pipeline is skipped rather than moved.
  const waiting = scope.kind === "ids"
    ? { organizationId: organization.id, id: { in: scope.ids }, pipelineId: null }
    : { ...buildLeadWhere(organization.id, { ...scope.filters, pipeline: "none" }, organization.timezone), pipelineId: null }
  const [leads, totalWaiting] = await Promise.all([
    prisma.lead.findMany({ where: waiting, select: { id: true }, orderBy: [{ receivedAt: "asc" }, { id: "asc" }], take: BATCH }),
    scope.kind === "waiting" ? prisma.lead.count({ where: waiting }) : Promise.resolve(0),
  ])
  const requested = scope.kind === "ids" ? scope.ids.length : leads.length

  let pushed = 0
  let failed = 0
  let firstError: string | null = null
  for (const lead of leads) {
    try {
      const moved = await prisma.$transaction((tx) => moveLeadStage(tx, {
        organizationId: organization.id, actorId: user.id, actorRole: membership.role, leadId: lead.id, toStageId: stage.id,
      }), { timeout: 20_000 })
      pushed += 1
      if (moved.stageChangeId && moved.lead.stageId) {
        await dispatchStageEntryAutomations({
          organizationId: organization.id, leadId: lead.id, stageId: moved.lead.stageId,
          leadStageChangeId: moved.stageChangeId, actorId: user.id,
        })
      }
    } catch (error) {
      if (!(error instanceof StageMoveError)) throw error
      failed += 1
      firstError ??= error.message
    }
  }

  revalidatePath("/dashboard/leads")
  revalidatePath("/dashboard")
  revalidatePath("/dashboard/pipelines")
  revalidatePath(`/dashboard/pipelines/${pipelineId}/board`)
  return {
    ok: true,
    data: {
      pushed,
      skipped: scope.kind === "ids" ? Math.max(0, requested - leads.length) : 0,
      failed,
      remaining: scope.kind === "waiting" ? Math.max(0, totalWaiting - leads.length) : 0,
      firstError,
    },
  }
}


/** Hides the "leads are waiting" notice for the rest of today. It comes back tomorrow, until no lead is waiting. */
export async function hideWaitingNoticeToday(): Promise<ActionResult> {
  const { user, organization } = await requireOrg()
  const { cookies } = await import("next/headers")
  const { formatDateInZone } = await import("@/lib/timezone")
  ;(await cookies()).set(DISMISS_COOKIE, `${user.id}:${formatDateInZone(new Date(), organization.timezone)}`, {
    path: "/dashboard",
    maxAge: 60 * 60 * 36,
    sameSite: "lax",
    httpOnly: true,
    secure: process.env.APP_URL?.startsWith("https://") ?? false,
  })
  return { ok: true }
}
