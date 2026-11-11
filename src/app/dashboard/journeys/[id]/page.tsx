import type { Metadata } from "next"
import { notFound, redirect } from "next/navigation"
import { gaps } from "@/lib/setup-gate"
import { requireOrg, requireNonTelecaller } from "@/lib/auth"
import { getJourney } from "@/lib/queries/journeys"
import { getJourneyStats } from "@/lib/queries/journey-stats"
import { JourneyHeader } from "@/components/journeys/journey-header"
import { JourneyBuilder } from "@/components/journeys/builder/journey-builder"
import { parseStoredGraph } from "@/lib/journeys/graph"
import { stripCompiled } from "@/lib/journeys/email-compile"
import { prisma } from "@/lib/db"
import { hasFeature } from "@/lib/entitlements"
import { entitlementsOf } from "@/lib/plan-service"
import type { TemplateContent } from "@/lib/whatsapp/templates"
import { numberFor } from "@/lib/whatsapp/routing-service"

export const metadata: Metadata = { title: "Journey" }

export default async function JourneyPage({ params }: { params: Promise<{ id: string }> }) {
  const { organization, membership } = await requireOrg()
  requireNonTelecaller(membership)
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") redirect("/dashboard/leads")
  const { id } = await params
  const journey = await getJourney(organization.id, id)
  if (!journey) notFound()
  const [allSenderRows, sources, stats, forms, pipelines, stageRows, products] = await Promise.all([
    prisma.campaignSender.findMany({ where: { organizationId: organization.id }, orderBy: { name: "asc" }, select: { id: true, name: true, email: true, verifiedAt: true } }),
    prisma.leadSource.findMany({ where: { organizationId: organization.id }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    journey.status === "DRAFT" ? Promise.resolve(null) : getJourneyStats(organization.id, journey.id),
    prisma.leadForm.findMany({ where: { organizationId: organization.id, deletedAt: null, kind: { in: ["LEAD_CAPTURE", "SIGNUP"] } }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.pipeline.findMany({ where: { organizationId: organization.id }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.pipelineStage.findMany({ where: { pipeline: { organizationId: organization.id } }, orderBy: [{ pipelineId: "asc" }, { position: "asc" }], select: { id: true, name: true, pipeline: { select: { name: true } } } }),
    prisma.product.findMany({ where: { organizationId: organization.id, deletedAt: null }, orderBy: { name: "asc" }, take: 500, select: { id: true, name: true } }),
  ])
  const entitlements = entitlementsOf(organization)
  const planAllows = hasFeature(entitlements, "WHATSAPP") && hasFeature(entitlements, "WA_JOURNEYS")
  const account = planAllows ? await numberFor(organization.id, "CAMPAIGN") : null
  const templateRows = account ? await prisma.whatsAppTemplate.findMany({ where: { organizationId: organization.id, account: { wabaId: account.wabaId }, status: "APPROVED" }, orderBy: [{ name: "asc" }, { language: "asc" }] }) : []
  const whatsapp = {
    available: planAllows && !!account,
    reason: !planAllows ? "Your plan does not include WhatsApp in journeys." : !account ? "Connect a WhatsApp number first, under WhatsApp, then Settings." : null,
    templates: templateRows.flatMap((row) => {
      const content = row.content as unknown as TemplateContent
      if (content.unsupported) return []
      return [{ id: row.id, name: row.name, language: row.language, category: row.category, body: content.body ?? "", variables: (content.variables ?? []).map((variable) => ({ index: variable.index, label: variable.label, example: variable.example, source: variable.source })) }]
    }),
  }
  const allSenders = allSenderRows.map((sender) => ({ id: sender.id, name: sender.name, email: sender.email, verified: !!sender.verifiedAt }))
  const senders = allSenders.filter((sender) => sender.verified)
  const smtpReady = !!(process.env.SMTP_HOST && process.env.SMTP_PORT && process.env.SMTP_USER && process.env.SMTP_PASS)
  const cronReady = !!process.env.CRON_SECRET
  const missing = await gaps(organization)
  return <div className="mx-auto max-w-6xl space-y-7 pb-10">
    <JourneyHeader journey={journey} active="builder" />
    <JourneyBuilder journeyId={journey.id} initialGraph={stripCompiled(parseStoredGraph(journey.draftGraph))} senders={senders} allSenders={allSenders} initialStats={stats} lookups={{ whatsapp, forms, sources, pipelines, products, stages: stageRows.map((stage) => ({ id: stage.id, name: stage.name, pipelineName: stage.pipeline.name })) }}
      launch={{ status: journey.status as "DRAFT" | "ACTIVE" | "PAUSED", sources, smtpReady, cronReady, gates: { email: missing.email, whatsapp: missing.whatsapp, pipeline: missing.pipeline } }} />
  </div>
}
