import "server-only"
import { prisma } from "@/lib/db"
import { hasFeature } from "@/lib/entitlements"
import { entitlementsOf } from "@/lib/plan-service"
import { parseBusinessHours } from "@/lib/business-hours"
import { emailSendingConfigured } from "@/lib/mailer"
import { readinessOf } from "@/lib/whatsapp/readiness-service"
import { buildSetup, checkNeed, type Need, type NeedAnswer, type SetupFacts, type SetupStatus } from "@/lib/setup-rules"

type OrganizationForSetup = Parameters<typeof entitlementsOf>[0] & { id: string; businessHours: unknown; autoAssignLeads: boolean }

/** Counts what a workspace has set up, in a handful of cheap queries. */
export async function loadSetupFacts(organization: OrganizationForSetup): Promise<SetupFacts> {
  const organizationId = organization.id
  const entitlements = entitlementsOf(organization)
  const [teammates, pipelines, pipelineAssignees, sources, verifiedSenders, whatsappAccounts, approvedTemplates, livePlans, leads] = await Promise.all([
    prisma.membership.count({ where: { organizationId, role: { not: "OWNER" }, user: { active: true } } }),
    prisma.pipeline.count({ where: { organizationId } }),
    prisma.pipelineAssignee.count({ where: { pipeline: { organizationId } } }),
    prisma.leadSource.count({ where: { organizationId, active: true, type: { notIn: ["WHATSAPP", "MANUAL", "IMPORT", "MEETING"] } } }),
    prisma.campaignSender.count({ where: { organizationId, verifiedAt: { not: null } } }),
    prisma.whatsAppAccount.findMany({ where: { organizationId, status: "CONNECTED" }, select: { checkOk: true, checkedAt: true, phoneStatus: true, codeVerification: true, nameStatus: true, accountReview: true, businessVerification: true, subscribed: true, qualityRating: true, messagingTier: true } }),
    prisma.whatsAppTemplate.count({ where: { organizationId, status: "APPROVED" } }),
    prisma.journey.count({ where: { organizationId, isPlan: true, status: "ACTIVE" } }),
    prisma.lead.count({ where: { organizationId } }),
  ])
  return {
    hoursSet: parseBusinessHours(organization.businessHours) !== null,
    teammates,
    pipelines,
    pipelineAssignees,
    autoAssignLeads: organization.autoAssignLeads,
    sources,
    planHasEmail: hasFeature(entitlements, "EMAIL"),
    emailServerReady: emailSendingConfigured(),
    verifiedSenders,
    planHasWhatsApp: hasFeature(entitlements, "WHATSAPP"),
    whatsappConnected: whatsappAccounts.length,
    whatsappReady: whatsappAccounts.filter((account) => !account.checkedAt || readinessOf(account).ready).length,
    approvedTemplates,
    livePlans,
    leads,
  }
}

export async function getSetupStatus(organization: OrganizationForSetup): Promise<{ status: SetupStatus; facts: SetupFacts }> {
  const facts = await loadSetupFacts(organization)
  return { status: buildSetup(facts), facts }
}

/** Asked by a feature before it continues, on the server as well as in the page: is this thing set up? */
export async function requireReady(organization: OrganizationForSetup, need: Need): Promise<NeedAnswer> {
  const { status, facts } = await getSetupStatus(organization)
  return checkNeed(status, facts, need)
}
