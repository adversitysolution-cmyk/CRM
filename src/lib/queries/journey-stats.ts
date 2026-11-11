import "server-only"
import { Prisma, type JourneyEnrollmentStatus } from "@prisma/client"
import { prisma } from "@/lib/db"
import { MIN_HUMAN_CLICK_MS } from "@/lib/journeys/engagement"
import { nodeTypeDef, parseStoredGraph } from "@/lib/journeys/graph"
import { HOLD_REASON_TEXT } from "@/lib/journeys/whatsapp-rules"
import type { JourneyStatsSnapshot, NodeStats } from "@/lib/journeys/stats-types"

const PAGE_SIZE = 25
// Same engagement rule as the engine: a click counts when it is not scanner-fast
// and, in "main link" mode, is on the tracked link (trackedUrl is null in "any" mode).
const ENGAGED = Prisma.sql`ev."type" = 'CLICKED' AND m."sentAt" IS NOT NULL
  AND ev."occurredAt" >= m."sentAt" + (${MIN_HUMAN_CLICK_MS} * interval '1 millisecond')
  AND (m."trackedUrl" IS NULL OR ev."url" = m."trackedUrl")`

export async function getJourneyStats(organizationId: string, journeyId: string): Promise<JourneyStatsSnapshot> {
  const [statusRows, exitRows, here, runs, msgRows, engaged, opened, unsubscribed, followUps, waEvents] = await Promise.all([
    prisma.journeyEnrollment.groupBy({ by: ["status"], where: { organizationId, journeyId }, _count: { _all: true } }),
    prisma.journeyEnrollment.groupBy({ by: ["exitReason"], where: { organizationId, journeyId, status: "EXITED" }, _count: { _all: true } }),
    prisma.journeyEnrollment.groupBy({ by: ["currentNodeId"], where: { organizationId, journeyId, status: { in: ["ACTIVE", "WAITING"] } }, _count: { _all: true } }),
    prisma.$queryRaw<{ nodeId: string; status: string; outcome: string | null; n: number }[]>(Prisma.sql`
      SELECT sr."nodeId", sr."status"::text AS status, sr."outcome", count(DISTINCT sr."enrollmentId")::int AS n
      FROM "JourneyStepRun" sr JOIN "JourneyEnrollment" e ON e."id" = sr."enrollmentId"
      WHERE e."journeyId" = ${journeyId} AND e."organizationId" = ${organizationId}
      GROUP BY 1, 2, 3`),
    prisma.$queryRaw<{ nodeId: string; channel: string; status: string; n: number }[]>(Prisma.sql`
      SELECT m."nodeId", m."channel"::text AS channel, m."status"::text AS status, count(*)::int AS n
      FROM "JourneyMessage" m JOIN "JourneyEnrollment" e ON e."id" = m."enrollmentId"
      WHERE e."journeyId" = ${journeyId} AND e."organizationId" = ${organizationId}
      GROUP BY 1, 2, 3`),
    prisma.$queryRaw<{ nodeId: string; n: number }[]>(Prisma.sql`
      SELECT m."nodeId", count(DISTINCT m."id")::int AS n
      FROM "JourneyMessageEvent" ev JOIN "JourneyMessage" m ON m."id" = ev."messageId" JOIN "JourneyEnrollment" e ON e."id" = m."enrollmentId"
      WHERE e."journeyId" = ${journeyId} AND e."organizationId" = ${organizationId} AND ${ENGAGED}
      GROUP BY 1`),
    prisma.$queryRaw<{ nodeId: string; n: number }[]>(Prisma.sql`
      SELECT m."nodeId", count(DISTINCT m."id")::int AS n
      FROM "JourneyMessageEvent" ev JOIN "JourneyMessage" m ON m."id" = ev."messageId" JOIN "JourneyEnrollment" e ON e."id" = m."enrollmentId"
      WHERE e."journeyId" = ${journeyId} AND e."organizationId" = ${organizationId} AND ev."type" = 'OPENED' AND m."channel" = 'EMAIL'
      GROUP BY 1`),
    prisma.$queryRaw<[{ n: number }]>(Prisma.sql`
      SELECT count(DISTINCT ev."messageId")::int AS n
      FROM "JourneyMessageEvent" ev JOIN "JourneyMessage" m ON m."id" = ev."messageId" JOIN "JourneyEnrollment" e ON e."id" = m."enrollmentId"
      WHERE e."journeyId" = ${journeyId} AND e."organizationId" = ${organizationId} AND ev."type" = 'UNSUBSCRIBED'`),
    prisma.$queryRaw<[{ n: number }]>(Prisma.sql`
      SELECT count(DISTINCT sr."enrollmentId")::int AS n
      FROM "JourneyStepRun" sr JOIN "JourneyEnrollment" e ON e."id" = sr."enrollmentId"
      WHERE e."journeyId" = ${journeyId} AND e."organizationId" = ${organizationId} AND sr."nodeType" = 'action.follow_up' AND sr."status" = 'SUCCESS'`),
    prisma.$queryRaw<{ nodeId: string; type: string; n: number }[]>(Prisma.sql`
      SELECT m."nodeId", ev."type"::text AS type, count(DISTINCT m."id")::int AS n
      FROM "JourneyMessageEvent" ev JOIN "JourneyMessage" m ON m."id" = ev."messageId" JOIN "JourneyEnrollment" e ON e."id" = m."enrollmentId"
      WHERE e."journeyId" = ${journeyId} AND e."organizationId" = ${organizationId} AND m."channel" = 'WHATSAPP' AND ev."type" IN ('DELIVERED', 'OPENED')
      GROUP BY 1, 2`),
  ])

  const totals: JourneyStatsSnapshot["totals"] = { all: 0 }
  for (const row of statusRows) { totals[row.status] = row._count._all; totals.all += row._count._all }
  const exitReasons: Record<string, number> = {}
  for (const row of exitRows) exitReasons[row.exitReason ?? "unknown"] = row._count._all

  const nodes: Record<string, NodeStats> = {}
  const node = (id: string) => (nodes[id] ??= { here: 0, done: 0, failed: 0 })
  for (const row of here) if (row.currentNodeId) node(row.currentNodeId).here = row._count._all
  for (const row of runs) {
    const stats = node(row.nodeId)
    if (row.status === "FAILED") stats.failed += row.n
    else if (row.status === "SUCCESS" && row.outcome !== "waiting") {
      stats.done += row.n
      if (row.outcome === "clicked") stats.branchClicked = (stats.branchClicked ?? 0) + row.n
      if (row.outcome === "no_click" || row.outcome === "no_email_to_watch") stats.branchTimeout = (stats.branchTimeout ?? 0) + row.n
      if (row.outcome === "yes") stats.branchYes = (stats.branchYes ?? 0) + row.n
      if (row.outcome === "no") stats.branchNo = (stats.branchNo ?? 0) + row.n
    }
  }
  const emails = { sent: 0, failed: 0, opened: 0, clicked: 0, unsubscribed: unsubscribed[0]?.n ?? 0 }
  const whatsapp = { sent: 0, failed: 0, delivered: 0, read: 0 }
  for (const row of waEvents) {
    if (row.type === "DELIVERED") whatsapp.delivered += row.n
    if (row.type === "OPENED") { whatsapp.read += row.n; node(row.nodeId).opened = row.n }
  }
  for (const row of msgRows) {
    const stats = node(row.nodeId)
    const channel = row.channel === "WHATSAPP" ? whatsapp : emails
    if (row.status === "SENT") { stats.sent = (stats.sent ?? 0) + row.n; channel.sent += row.n }
    if (row.status === "FAILED") channel.failed += row.n
  }
  for (const row of engaged) { node(row.nodeId).clicked = row.n; emails.clicked += row.n }
  for (const row of opened) { node(row.nodeId).opened = row.n; emails.opened += row.n }
  return { totals, exitReasons, emails, whatsapp, followUps: followUps[0]?.n ?? 0, nodes }
}

export async function listJourneyEnrollments(organizationId: string, journeyId: string, filters: { status?: string; q?: string; page?: number }) {
  const status = ["ACTIVE", "WAITING", "ON_HOLD", "COMPLETED", "EXITED", "FAILED"].includes(filters.status ?? "") ? (filters.status as JourneyEnrollmentStatus) : undefined
  const q = filters.q?.trim().slice(0, 100)
  const where: Prisma.JourneyEnrollmentWhereInput = {
    organizationId, journeyId,
    ...(status ? { status } : {}),
    ...(q ? { lead: { OR: [{ name: { contains: q, mode: "insensitive" } }, { email: { contains: q, mode: "insensitive" } }] } } : {}),
  }
  const page = Math.max(1, Math.min(10_000, filters.page || 1))
  const [total, rows, version] = await Promise.all([
    prisma.journeyEnrollment.count({ where }),
    prisma.journeyEnrollment.findMany({
      where, orderBy: { enrolledAt: "desc" }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE,
      select: { id: true, status: true, currentNodeId: true, nextRunAt: true, enrolledAt: true, completedAt: true, exitReason: true, lastError: true, leadId: true, lead: { select: { name: true, email: true } } },
    }),
    prisma.journeyVersion.findFirst({ where: { journeyId }, orderBy: { version: "desc" }, select: { graph: true } }),
  ])
  const labels = new Map(parseStoredGraph(version?.graph).nodes.map((n) => [n.id, nodeTypeDef(n.type)?.label ?? n.type]))
  return { total, page, pageSize: PAGE_SIZE, rows: rows.map((row) => ({ ...row, stepLabel: row.currentNodeId ? labels.get(row.currentNodeId) ?? null : null })) }
}

export type TimelineItem = { at: string; kind: "step" | "email" | "event"; title: string; detail?: string; tone: "ok" | "warn" | "bad" | "info" }

export async function getEnrollmentTimeline(organizationId: string, enrollmentId: string) {
  const enrollment = await prisma.journeyEnrollment.findFirst({
    where: { id: enrollmentId, organizationId },
    include: { lead: { select: { id: true, name: true, email: true } }, version: { select: { graph: true } }, journey: { select: { name: true } } },
  })
  if (!enrollment) return null
  const graphNodes = parseStoredGraph(enrollment.version.graph).nodes
  const labels = new Map(graphNodes.map((n) => [n.id, nodeTypeDef(n.type)?.label ?? n.type]))
  const types = new Map(graphNodes.map((n) => [n.id, n.type]))
  const [runs, messages] = await Promise.all([
    prisma.journeyStepRun.findMany({ where: { enrollmentId }, orderBy: { createdAt: "asc" }, select: { createdAt: true, nodeId: true, status: true, outcome: true, error: true } }),
    prisma.journeyMessage.findMany({ where: { enrollmentId }, orderBy: { createdAt: "asc" }, select: { id: true, nodeId: true, channel: true, subject: true, status: true, sentAt: true, lastError: true, createdAt: true, events: { orderBy: { occurredAt: "asc" }, select: { type: true, url: true, occurredAt: true } } } }),
  ])
  const items: TimelineItem[] = [{ at: enrollment.enrolledAt.toISOString(), kind: "step", title: "Entered the journey", tone: "info" }]
  for (const run of runs) {
    const label = labels.get(run.nodeId) ?? "Step"
    // Triggers are covered by "Entered the journey"; email outcomes by the email lines below.
    if (types.get(run.nodeId)?.startsWith("trigger.")) continue
    if (types.get(run.nodeId) === "action.email" && run.status !== "SKIPPED") continue
    if (run.status === "FAILED") items.push({ at: run.createdAt.toISOString(), kind: "step", title: `${label} failed`, detail: run.error ?? undefined, tone: "bad" })
    else if (run.status === "SKIPPED") items.push({ at: run.createdAt.toISOString(), kind: "step", title: `${label}: left the journey`, detail: run.outcome?.replaceAll("_", " "), tone: "warn" })
    else if (run.outcome === "waiting") items.push({ at: run.createdAt.toISOString(), kind: "step", title: "Waiting for a click", tone: "info" })
    else if (run.outcome === "yes" || run.outcome === "no") items.push({ at: run.createdAt.toISOString(), kind: "step", title: `${label}: ${run.outcome === "yes" ? "Yes" : "No"}`, tone: "info" })
    else if (run.outcome === "clicked") items.push({ at: run.createdAt.toISOString(), kind: "step", title: "Clicked the link: took the Clicked branch", tone: "ok" })
    else if (run.outcome === "no_click") items.push({ at: run.createdAt.toISOString(), kind: "step", title: "No click in time: took the No click branch", tone: "warn" })
    else if (run.nodeId) items.push({ at: run.createdAt.toISOString(), kind: "step", title: label, tone: "info" })
  }
  for (const message of messages) {
    items.push({ at: (message.sentAt ?? message.createdAt).toISOString(), kind: "email", title: `${message.channel === "WHATSAPP" ? "WhatsApp" : "Email"} ${message.status === "SENT" ? "sent" : message.status.toLowerCase()}: ${message.subject ?? ""}`, detail: message.lastError ?? undefined, tone: message.status === "SENT" ? "ok" : message.status === "FAILED" ? "bad" : "warn" })
    for (const event of message.events) {
      if (event.type === "SENT" || event.type === "FAILED") continue
      items.push({ at: event.occurredAt.toISOString(), kind: "event", title: event.type === "OPENED" ? (message.channel === "WHATSAPP" ? "Read the message" : "Opened the email") : event.type === "DELIVERED" ? "Delivered" : event.type === "CLICKED" ? "Clicked a link" : event.type === "UNSUBSCRIBED" ? "Unsubscribed" : event.type.toLowerCase(), detail: event.url ?? undefined, tone: event.type === "UNSUBSCRIBED" ? "bad" : "info" })
    }
  }
  if (enrollment.status === "ON_HOLD" && enrollment.heldAt) items.push({ at: enrollment.heldAt.toISOString(), kind: "step", title: "Put on hold", detail: enrollment.heldReason ? (HOLD_REASON_TEXT[enrollment.heldReason] ?? enrollment.heldReason).replace(/^./, (c) => c.toUpperCase()) : undefined, tone: "warn" })
  if (enrollment.resumedAt) items.push({ at: enrollment.resumedAt.toISOString(), kind: "step", title: "Resumed after a team member was in touch", tone: "info" })
  if (enrollment.completedAt) items.push({ at: enrollment.completedAt.toISOString(), kind: "step", title: enrollment.status === "EXITED" ? `Left the journey${enrollment.exitReason ? `: ${enrollment.exitReason.replaceAll("_", " ")}` : ""}` : "Journey completed", tone: enrollment.status === "EXITED" ? "warn" : "ok" })
  items.sort((a, b) => a.at.localeCompare(b.at))
  return {
    enrollment: { id: enrollment.id, status: enrollment.status, lastError: enrollment.lastError, journeyName: enrollment.journey.name, lead: enrollment.lead },
    items,
    unknownDelivery: messages.some((m) => m.status === "QUEUED"),
  }
}
