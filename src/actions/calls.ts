"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireOrg } from "@/lib/auth";
import {
  generateCallScript,
  generateWhatsAppMessage,
  generateEmailDraft,
  type ScriptLeadContext,
} from "@/lib/ai-script";
import { moveLeadStage, StageMoveError } from "@/lib/move-lead-stage";
import { dispatchStageEntryAutomations } from "@/lib/automation-dispatch";
import { placeCall } from "@/lib/providers/telephony";
import { leadPhoneE164 } from "@/lib/whatsapp/lead-chat";
import { rateLimit } from "@/lib/rate-limit";
import { sendWhatsAppMessage } from "@/lib/providers/whatsapp";
import { sendLeadEmail } from "@/lib/mailer";
import { stageAllows } from "@/lib/stage";
import { entitlementsOf } from "@/lib/plan-service"
import { markReplied, restartReplyClock } from "@/lib/lead-reply";
import { logLeadEvent } from "@/lib/lead-events";
import type { ActionResult } from "@/actions/auth";
import type { CallOutcome, Lead, LeadLostReason, Organization } from "@prisma/client";

async function getOwnedLead(
  organizationId: string,
  leadId: string,
  userId: string,
  role: string,
) {
  const lead = await prisma.lead.findFirst({
    where: { id: leadId, organizationId },
    include: { pipelineStage: true },
  });
  if (!lead) return null;
  const canManageAll = role === "OWNER" || role === "ADMIN";
  if (!canManageAll && lead.assignedToId !== userId) return null;
  return lead;
}

const updateLeadEstimateSchema = z.object({
  leadId: z.string().min(1),
  estimatedValue: z.coerce
    .number()
    .positive("Enter an estimated value greater than 0")
    .max(999_999_999, "Estimated value is too large"),
});

export type UpdateLeadEstimateResult = ActionResult<{ savedAt: number }>;

/**
 * Workers can submit an estimate only for the lead currently assigned to
 * them. The saved amount is intentionally returned without the value: the
 * worker UI confirms submission but keeps pipeline value reporting private
 * to owners/admins on the Kanban board.
 */
export async function updateLeadEstimate(
  _previous: unknown,
  formData: FormData,
): Promise<UpdateLeadEstimateResult> {
  const { organization, user, membership } = await requireOrg();
  if (membership.role !== "TELECALLER" && membership.role !== "MEMBER") {
    return {
      ok: false,
      message: "Only the assigned worker can submit an estimate",
    };
  }

  const parsed = updateLeadEstimateSchema.safeParse({
    leadId: formData.get("leadId"),
    estimatedValue: formData.get("estimatedValue"),
  });
  if (!parsed.success) {
    return {
      ok: false,
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const lead = await prisma.lead.findFirst({
    where: {
      id: parsed.data.leadId,
      organizationId: organization.id,
      assignedToId: user.id,
    },
    select: { id: true, pipelineId: true },
  });
  if (!lead) {
    return {
      ok: false,
      message: "Lead not found or no longer assigned to you",
    };
  }

  await prisma.lead.update({
    where: { id: lead.id },
    data: { value: parsed.data.estimatedValue },
  });
  revalidatePath(`/dashboard/calls/${lead.id}`);
  if (lead.pipelineId) {
    revalidatePath(`/dashboard/pipelines/${lead.pipelineId}/board`);
  }

  return { ok: true, data: { savedAt: Date.now() } };
}

const saveQualificationSchema = z.object({
  leadId: z.string().min(1),
  serviceInterest: z.string().trim().min(1, "Required").max(200),
  budgetRange: z.string().trim().min(1, "Required").max(50),
  timeline: z.string().trim().min(1, "Required").max(50),
  decisionMaker: z.enum(["true", "false"]),
  qualificationNote: z.string().trim().max(1000).optional(),
});

export type SaveQualificationResult = ActionResult<{
  serviceInterest: string;
  budgetRange: string;
  timeline: string;
  decisionMaker: boolean;
}>;

/** Same assignment rule as updateLeadEstimate — only the worker currently owning this lead can qualify it. */
export async function saveQualification(
  _previous: unknown,
  formData: FormData,
): Promise<SaveQualificationResult> {
  const { organization, user, membership } = await requireOrg();
  if (membership.role !== "TELECALLER" && membership.role !== "MEMBER") {
    return { ok: false, message: "Only the assigned worker can qualify a lead" };
  }

  const parsed = saveQualificationSchema.safeParse({
    leadId: formData.get("leadId"),
    serviceInterest: formData.get("serviceInterest"),
    budgetRange: formData.get("budgetRange"),
    timeline: formData.get("timeline"),
    decisionMaker: formData.get("decisionMaker"),
    qualificationNote: formData.get("qualificationNote") || undefined,
  });
  if (!parsed.success) {
    return { ok: false, fieldErrors: parsed.error.flatten().fieldErrors };
  }

  const lead = await prisma.lead.findFirst({
    where: { id: parsed.data.leadId, organizationId: organization.id, assignedToId: user.id },
    select: { id: true },
  });
  if (!lead) return { ok: false, message: "Lead not found or no longer assigned to you" };

  await prisma.lead.update({
    where: { id: lead.id },
    data: {
      serviceInterest: parsed.data.serviceInterest,
      budgetRange: parsed.data.budgetRange,
      timeline: parsed.data.timeline,
      decisionMaker: parsed.data.decisionMaker === "true",
      qualificationNote: parsed.data.qualificationNote?.trim() || null,
      qualifiedAt: new Date(),
      qualifiedById: user.id,
    },
  });
  revalidatePath(`/dashboard/calls/${lead.id}`);

  return {
    ok: true,
    data: {
      serviceInterest: parsed.data.serviceInterest,
      budgetRange: parsed.data.budgetRange,
      timeline: parsed.data.timeline,
      decisionMaker: parsed.data.decisionMaker === "true",
    },
  };
}

async function buildScriptContext(
  lead: Lead,
  organization: Organization,
): Promise<ScriptLeadContext> {
  const recentCalls = await prisma.callLog.findMany({
    where: { leadId: lead.id },
    orderBy: { createdAt: "desc" },
    take: 8,
    select: { notes: true, outcome: true, stageAfter: true, createdAt: true },
  });

  // Build rich call history: "[22 Sep] CONNECTED → FOLLOW_UP: <note>"
  const recentNotes = recentCalls.map((c) => {
    const date = c.createdAt.toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
    });
    const header = `[${date}] ${c.outcome} → ${c.stageAfter}`;
    return c.notes ? `${header}: ${c.notes}` : header;
  });

  return {
    name: lead.name,
    email: lead.email,
    phone: lead.phone,
    sourceName: lead.sourceName,
    sourceType: lead.sourceType,
    stage: lead.stage,
    data: lead.data as Record<string, unknown>,
    organizationName: organization.name,
    companyType: organization.companyType,
    businessDescription: organization.businessDescription,
    recentNotes,
  };
}

const logCallSchema = z.object({
  leadId: z.string().min(1),
  outcome: z.enum([
    "CONNECTED",
    "NOT_ANSWERED",
    "BUSY",
    "SWITCHED_OFF",
    "WRONG_NUMBER",
    "CALLBACK_REQUESTED",
    "CONVERTED",
    "NOT_INTERESTED",
  ]),
  stageId: z.string().min(1, "Choose a stage"),
  notes: z.string().trim().max(4000).optional(),
  nextFollowUpAt: z.string().optional(),
  noFollowUpReason: z.string().trim().max(500).optional(),
  lostReason: z
    .enum(["BUDGET", "TIMING", "COMPETITOR", "UNRESPONSIVE", "NOT_QUALIFIED", "OTHER"])
    .optional(),
  lostReasonNote: z.string().trim().max(500).optional(),
  durationSec: z.coerce.number().int().min(0).max(36000).optional(),
  correctPhone: z.string().trim().max(25).optional(),
  noCorrectNumber: z.string().optional(),
});

export type LogCallResult = ActionResult<{
  ownershipTransferred: boolean;
  toStageName: string;
  toAssigneeName: string | null;
  teamName: string | null;
}>;

export async function logCall(
  _prev: unknown,
  formData: FormData,
): Promise<LogCallResult> {
  const { organization, user, membership } = await requireOrg();

  const parsed = logCallSchema.safeParse({
    leadId: formData.get("leadId"),
    outcome: formData.get("outcome"),
    stageId: formData.get("stageId"),
    notes: formData.get("notes") || undefined,
    nextFollowUpAt: formData.get("nextFollowUpAt") || undefined,
    noFollowUpReason: formData.get("noFollowUpReason") || undefined,
    lostReason: formData.get("lostReason") || undefined,
    lostReasonNote: formData.get("lostReasonNote") || undefined,
    durationSec: formData.get("durationSec") || undefined,
    correctPhone: formData.get("correctPhone") || undefined,
    noCorrectNumber: formData.get("noCorrectNumber") || undefined,
  });
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please fill in the call outcome and resulting stage.",
    };
  }

  const lead = await getOwnedLead(
    organization.id,
    parsed.data.leadId,
    user.id,
    membership.role,
  );
  if (!lead)
    return { ok: false, message: "Lead not found or not assigned to you" };

  const destinationStage = await prisma.pipelineStage.findFirst({
    where: { id: parsed.data.stageId, pipeline: { organizationId: organization.id } },
    select: { isWonStage: true, isLostStage: true },
  });
  // Outcome rules, so the log always tells a true story.
  if (["NOT_ANSWERED", "BUSY", "SWITCHED_OFF", "WRONG_NUMBER"].includes(parsed.data.outcome) && destinationStage?.isWonStage)
    return { ok: false, message: "Nobody was spoken to on this call, so the lead cannot move to a won stage." };
  if (parsed.data.outcome === "CONVERTED" && !destinationStage?.isWonStage)
    return { ok: false, message: "A converted call must move the lead to a won stage. If none is listed for you, ask an admin to give telecallers a won stage in this pipeline." };
  let correctedPhone: string | null = null;
  if (parsed.data.outcome === "WRONG_NUMBER") {
    if (parsed.data.noCorrectNumber) {
      if ((parsed.data.notes ?? "").trim().length < 5)
        return { ok: false, message: "Write in the notes why there is no other number for this lead." };
    } else {
      const candidate = parsed.data.correctPhone ?? "";
      const digits = candidate.replace(/\D/g, "");
      if (!/^\+?[0-9\s().-]{7,25}$/.test(candidate) || digits.length < 7)
        return { ok: false, message: "Enter the correct phone number, or tick that you have no other number." };
      if (digits === (lead.phone ?? "").replace(/\D/g, ""))
        return { ok: false, message: "That is the same number that was wrong. Enter a different one." };
      correctedPhone = candidate.trim();
    }
  }
  // A won/lost stage has its own next step (reconnect/recycle) — only an
  // open stage requires the telecaller to set one explicitly, so a call log
  // can never silently leave a lead with no next action.
  const isTerminalStage = destinationStage?.isWonStage || destinationStage?.isLostStage
  if (!isTerminalStage && !parsed.data.nextFollowUpAt && !parsed.data.noFollowUpReason?.trim()) {
    return {
      ok: false,
      message: "Set a follow-up date, or explain why no follow-up is needed.",
    };
  }
  if (destinationStage?.isLostStage && !parsed.data.lostReason) {
    return { ok: false, message: "Choose a reason for losing this lead." };
  }

  const nextFollowUpAt = parsed.data.nextFollowUpAt
    ? new Date(parsed.data.nextFollowUpAt)
    : null;
  const now = new Date();

  let stageChangeId: string | null = null;
  let finalStageId: string | null = null;
  let pipelineId: string | null = null;
  let handoff: {
    ownershipTransferred: boolean;
    toStageName: string;
    toAssigneeName: string | null;
    teamName: string | null;
  } | null = null;
  try {
    const result = await prisma.$transaction(
      async (tx) => {
        const moved = await moveLeadStage(tx, {
          organizationId: organization.id,
          actorId: user.id,
          actorRole: membership.role,
          leadId: lead.id,
          toStageId: parsed.data.stageId,
          lostReason: parsed.data.lostReason as LeadLostReason | undefined,
          lostReasonNote: parsed.data.lostReasonNote,
        });
        await tx.callLog.create({
          data: {
            leadId: lead.id,
            organizationId: organization.id,
            calledById: user.id,
            outcome: parsed.data.outcome as CallOutcome,
            notes: parsed.data.notes ?? null,
            stageAfter: moved.lead.stage,
            nextFollowUpAt,
            noFollowUpReason: nextFollowUpAt ? null : parsed.data.noFollowUpReason?.trim() || null,
            durationSec: parsed.data.durationSec ?? null,
          },
        });
        await tx.lead.update({
          where: { id: lead.id },
          data: { lastContactedAt: now, nextFollowUpAt, ...(correctedPhone ? { phone: correctedPhone } : {}) },
        });
        return moved;
      },
      { timeout: 30000 },
    );
    stageChangeId = result.stageChangeId;
    finalStageId = result.lead.stageId;
    pipelineId = result.lead.pipelineId;
    handoff = result.handoff;
  } catch (error) {
    if (error instanceof StageMoveError)
      return { ok: false, message: error.message };
    throw error;
  }
  if (pipelineId) revalidatePath(`/dashboard/pipelines/${pipelineId}/board`);
  // A call is an answer: if the customer was waiting for one, the reply clock stops.
  await markReplied({ organizationId: organization.id, leadId: lead.id, actorId: user.id });

  // Outside the transaction, same reasoning as moveLeadCard: an external
  // call must never hold the org row lock or roll back a move that landed.
  if (stageChangeId && finalStageId) {
    await dispatchStageEntryAutomations({
      organizationId: organization.id,
      leadId: lead.id,
      stageId: finalStageId,
      leadStageChangeId: stageChangeId,
      actorId: user.id,
    });
  }

  if (handoff?.ownershipTransferred) {
    revalidatePath("/dashboard/calls");
    revalidatePath("/dashboard");
    const query = new URLSearchParams({ moved: "1", to: handoff.toStageName });
    if (handoff.toAssigneeName) query.set("owner", handoff.toAssigneeName);
    redirect(`/dashboard/calls?${query.toString()}`);
  }
  revalidatePath(`/dashboard/calls/${lead.id}`);
  revalidatePath("/dashboard/calls");
  revalidatePath("/dashboard");
  return { ok: true, data: handoff! };
}

export type GenerateScriptResult = ActionResult<{ script: string }>;

export async function generateScriptForLead(
  leadId: string,
): Promise<GenerateScriptResult> {
  const { organization, user, membership } = await requireOrg();

  const lead = await getOwnedLead(
    organization.id,
    leadId,
    user.id,
    membership.role,
  );
  if (!lead)
    return { ok: false, message: "Lead not found or not assigned to you" };

  const context = await buildScriptContext(lead, organization);
  const script = await generateCallScript(context);

  await prisma.lead.update({
    where: { id: leadId },
    data: { aiScript: script, aiScriptAt: new Date() },
  });
  revalidatePath(`/dashboard/calls/${leadId}`);
  return { ok: true, data: { script } };
}

const reassignSchema = z.object({
  leadId: z.string().min(1),
  assignedToId: z.string().min(1),
});

export async function reassignLead(
  _prev: unknown,
  formData: FormData,
): Promise<ActionResult> {
  const { organization, user, membership } = await requireOrg();
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") {
    return { ok: false, message: "Only owners and admins can reassign leads" };
  }

  const parsed = reassignSchema.safeParse({
    leadId: formData.get("leadId"),
    assignedToId: formData.get("assignedToId"),
  });
  if (!parsed.success) return { ok: false, message: "Invalid request" };

  const [lead, telecaller] = await Promise.all([
    prisma.lead.findFirst({
      where: { id: parsed.data.leadId, organizationId: organization.id },
    }),
    prisma.membership.findFirst({
      where: {
        userId: parsed.data.assignedToId,
        organizationId: organization.id,
        role: { in: ["TELECALLER", "MEMBER"] },
      },
    }),
  ]);
  if (!lead || !telecaller)
    return { ok: false, message: "Lead or team member not found" };

  await prisma.lead.update({
    where: { id: lead.id },
    data: { assignedToId: telecaller.userId, assignedAt: new Date(), needsFollowUpAt: null },
  });
  await restartReplyClock(organization.id, [lead.id]);
  const newOwner = await prisma.user.findUnique({ where: { id: telecaller.userId }, select: { name: true } });
  await logLeadEvent({ organizationId: organization.id, leadId: lead.id, type: "REASSIGNED", actorId: user.id, ownerId: telecaller.userId, summary: `Assigned to ${newOwner?.name ?? "a team member"} by hand` });
  await prisma.notification.create({
    data: {
      recipientId: telecaller.userId,
      organizationId: organization.id,
      type: "LEAD_ASSIGNED",
      priority: "IMPORTANT",
      title: "New lead assigned",
      body: `${lead.name ?? "A lead"} was assigned to you.`,
      href: `/dashboard/calls/${lead.id}`,
      dedupeKey: `manual-assignment:${lead.id}:${telecaller.userId}:${Date.now()}`,
    },
  });

  revalidatePath(`/dashboard/calls/${lead.id}`);
  revalidatePath("/dashboard/calls");
  // The Leads list and the boards show who a lead is assigned to, so they must refresh too.
  revalidatePath("/dashboard/leads");
  revalidatePath("/dashboard");
  if (lead.pipelineId) revalidatePath(`/dashboard/pipelines/${lead.pipelineId}/board`);
  return { ok: true };
}

const bulkAssignSchema = z.object({
  leadIds: z.array(z.string().min(1)).min(1).max(500),
  assignedToId: z.string().min(1),
});

export type BulkAssignResult = ActionResult<{ assigned: number }>;

/**
 * The only way leads get assigned by hand — an owner/admin filters the
 * leads list down to a set (by pipeline, source, etc.), selects some or all
 * of them, and picks one telecaller or member for the whole batch. The only
 * *other* way a lead's assignment ever changes is moveLeadStage's per-stage
 * default-owner auto-handoff (src/lib/move-lead-stage.ts) — never a pool or
 * background rule, just a stage's admin-configured single owner.
 */
export async function bulkAssignLeads(
  leadIds: string[],
  assignedToId: string,
): Promise<BulkAssignResult> {
  const { organization, user, membership } = await requireOrg();
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") {
    return { ok: false, message: "Only owners and admins can assign leads" };
  }

  const parsed = bulkAssignSchema.safeParse({ leadIds, assignedToId });
  if (!parsed.success) return { ok: false, message: "Invalid request" };

  const telecaller = await prisma.membership.findFirst({
    where: {
      userId: parsed.data.assignedToId,
      organizationId: organization.id,
      role: { in: ["TELECALLER", "MEMBER"] },
      user: { active: true },
    },
  });
  if (!telecaller) return { ok: false, message: "Team member not found" };

  const result = await prisma.lead.updateMany({
    where: { id: { in: parsed.data.leadIds }, organizationId: organization.id },
    data: { assignedToId: telecaller.userId, assignedAt: new Date(), needsFollowUpAt: null },
  });
  const assignedLeads = await prisma.lead.findMany({
    where: { id: { in: parsed.data.leadIds }, organizationId: organization.id },
    select: { id: true, name: true },
  });
  await restartReplyClock(organization.id, assignedLeads.map((lead) => lead.id));
  const assigneeName = (await prisma.user.findUnique({ where: { id: telecaller.userId }, select: { name: true } }))?.name ?? "a team member";
  await prisma.leadEvent.createMany({
    data: assignedLeads.map((lead) => ({ organizationId: organization.id, leadId: lead.id, type: "REASSIGNED", actorId: user.id, ownerId: telecaller.userId, summary: `Assigned to ${assigneeName} by hand` })),
  });
  await prisma.notification.createMany({
    data: assignedLeads.map((lead) => ({
      recipientId: telecaller.userId,
      organizationId: organization.id,
      type: "LEAD_ASSIGNED",
      priority: "IMPORTANT" as const,
      title: "New lead assigned",
      body: `${lead.name ?? "A lead"} was assigned to you.`,
      href: `/dashboard/calls/${lead.id}`,
      dedupeKey: `bulk-assignment:${lead.id}:${telecaller.userId}:${Date.now()}`,
    })),
  });

  revalidatePath("/dashboard/leads");
  revalidatePath("/dashboard/calls");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/pipelines", "layout");
  return { ok: true, data: { assigned: result.count } };
}

/** `dial` is set when the call is made from the telecaller's own SIM: the phone opens its dialer with it. `providerCallId` is set when a telephony provider placed the call. */
export type PlaceCallActionResult = ActionResult<{ providerCallId?: string; dial?: string }>;

/**
 * Initiates a call through whatever telephony provider is configured. The
 * telecaller's browser never receives the lead's raw phone number — it goes
 * straight from this server action to the provider.
 */
export async function placeCallForLead(
  leadId: string,
): Promise<PlaceCallActionResult> {
  const { organization, user, membership } = await requireOrg();

  const lead = await getOwnedLead(
    organization.id,
    leadId,
    user.id,
    membership.role,
  );
  if (!lead)
    return { ok: false, message: "Lead not found or not assigned to you" };
  if (!lead.phone)
    return { ok: false, message: "This lead has no phone number on file" };

  // No telephony provider: the call is made from the SIM in the telecaller's own phone. The number reaches the browser only now, for this one
  // lead, and only for its owner, and every tap is written on the lead's timeline, so a call that was started can always be asked about.
  if (!process.env.TELEPHONY_PROVIDER) {
    if (!(await rateLimit(`dial:${user.id}`, 30, 60_000)).allowed) return { ok: false, message: "You have started a lot of calls in a minute. Wait a moment." };
    const e164 = leadPhoneE164(lead.phone, organization.timezone);
    if (!e164) return { ok: false, message: "This lead's phone number does not look right. Ask an admin to correct it." };
    await logLeadEvent({ organizationId: organization.id, leadId: lead.id, type: "CALL_STARTED", actorId: user.id, ownerId: user.id, summary: "Started a call from their phone" }).catch(() => undefined);
    return { ok: true, data: { dial: `tel:${e164}` } };
  }

  const result = await placeCall({
    telecallerUserId: user.id,
    leadId: lead.id,
    leadPhone: lead.phone,
  });
  if (!result.ok) return { ok: false, message: result.message };
  return { ok: true, data: { providerCallId: result.providerCallId } };
}

export type GenerateDraftResult = ActionResult<{
  subject?: string;
  body: string;
}>;

export async function generateWhatsAppDraft(
  leadId: string,
): Promise<GenerateDraftResult> {
  const { organization, user, membership } = await requireOrg();
  const lead = await getOwnedLead(
    organization.id,
    leadId,
    user.id,
    membership.role,
  );
  if (!lead)
    return { ok: false, message: "Lead not found or not assigned to you" };
  if (!stageAllows(lead.pipelineStage, "WHATSAPP", entitlementsOf(organization)))
    return { ok: false, message: "WhatsApp is not enabled for this stage" };

  const context = await buildScriptContext(lead, organization);
  const body = await generateWhatsAppMessage(context);
  return { ok: true, data: { body } };
}

export async function generateEmailDraftForLead(
  leadId: string,
): Promise<GenerateDraftResult> {
  const { organization, user, membership } = await requireOrg();
  const lead = await getOwnedLead(
    organization.id,
    leadId,
    user.id,
    membership.role,
  );
  if (!lead)
    return { ok: false, message: "Lead not found or not assigned to you" };
  if (!stageAllows(lead.pipelineStage, "EMAIL", entitlementsOf(organization)))
    return { ok: false, message: "Email is not enabled for this stage" };

  const context = await buildScriptContext(lead, organization);
  const draft = await generateEmailDraft(context);
  return { ok: true, data: draft };
}

const sendWhatsAppSchema = z.object({
  leadId: z.string().min(1),
  body: z.string().trim().min(1).max(2000),
});

export type SendMessageResult = ActionResult<{
  status: "SENT" | "QUEUED" | "FAILED";
  providerMessage?: string;
}>;

export async function sendWhatsAppToLead(
  _prev: unknown,
  formData: FormData,
): Promise<SendMessageResult> {
  const { organization, user, membership } = await requireOrg();

  const parsed = sendWhatsAppSchema.safeParse({
    leadId: formData.get("leadId"),
    body: formData.get("body"),
  });
  if (!parsed.success) return { ok: false, message: "Message can't be empty" };

  const lead = await getOwnedLead(
    organization.id,
    parsed.data.leadId,
    user.id,
    membership.role,
  );
  if (!lead)
    return { ok: false, message: "Lead not found or not assigned to you" };
  if (!stageAllows(lead.pipelineStage, "WHATSAPP", entitlementsOf(organization)))
    return { ok: false, message: "WhatsApp is not enabled for this stage" };
  if (!lead.phone)
    return { ok: false, message: "This lead has no phone number on file" };

  const result = await sendWhatsAppMessage({
    toPhone: lead.phone,
    body: parsed.data.body,
    leadId: lead.id,
  });

  await prisma.leadMessage.create({
    data: {
      leadId: lead.id,
      organizationId: organization.id,
      sentById: user.id,
      channel: "WHATSAPP",
      status: result.ok ? "SENT" : "QUEUED",
      body: parsed.data.body,
      providerError: result.ok ? null : result.message,
    },
  });
  if (result.ok) await markReplied({ organizationId: organization.id, leadId: lead.id, actorId: user.id });

  revalidatePath(`/dashboard/calls/${lead.id}`);
  return {
    ok: true,
    data: {
      status: result.ok ? "SENT" : "QUEUED",
      providerMessage: result.ok ? undefined : result.message,
    },
  };
}

const sendEmailSchema = z.object({
  leadId: z.string().min(1),
  subject: z.string().trim().min(1).max(200),
  body: z.string().trim().min(1).max(5000),
});

export async function sendEmailToLead(
  _prev: unknown,
  formData: FormData,
): Promise<SendMessageResult> {
  const { organization, user, membership } = await requireOrg();

  const parsed = sendEmailSchema.safeParse({
    leadId: formData.get("leadId"),
    subject: formData.get("subject"),
    body: formData.get("body"),
  });
  if (!parsed.success)
    return { ok: false, message: "Subject and message body are required" };

  const lead = await getOwnedLead(
    organization.id,
    parsed.data.leadId,
    user.id,
    membership.role,
  );
  if (!lead)
    return { ok: false, message: "Lead not found or not assigned to you" };
  if (!stageAllows(lead.pipelineStage, "EMAIL", entitlementsOf(organization)))
    return { ok: false, message: "Email is not enabled for this stage" };
  if (!lead.email)
    return { ok: false, message: "This lead has no email on file" };

  const result = await sendLeadEmail({
    to: lead.email,
    subject: parsed.data.subject,
    body: parsed.data.body,
  });

  await prisma.leadMessage.create({
    data: {
      leadId: lead.id,
      organizationId: organization.id,
      sentById: user.id,
      channel: "EMAIL",
      status: result.ok ? "SENT" : "QUEUED",
      subject: parsed.data.subject,
      body: parsed.data.body,
      providerError: result.ok ? null : result.message,
    },
  });
  if (result.ok) await markReplied({ organizationId: organization.id, leadId: lead.id, actorId: user.id });

  revalidatePath(`/dashboard/calls/${lead.id}`);
  return {
    ok: true,
    data: {
      status: result.ok ? "SENT" : "QUEUED",
      providerMessage: result.ok ? undefined : result.message,
    },
  };
}

const updateLeadSchema = z.object({
  leadId: z.string().min(1),
  name: z.string().trim().max(160).optional(),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Enter a valid email")
    .or(z.literal(""))
    .optional(),
  phone: z.string().trim().max(30).optional(),
});

/** Corrects a lead's own contact details — the telecaller on their own lead, or an owner/admin on any lead. */
export async function updateLeadContact(
  _prev: unknown,
  formData: FormData,
): Promise<ActionResult> {
  const { organization, user, membership } = await requireOrg();

  const parsed = updateLeadSchema.safeParse({
    leadId: formData.get("leadId"),
    name: formData.get("name") || undefined,
    email: formData.get("email") || "",
    phone: formData.get("phone") || undefined,
  });
  if (!parsed.success) {
    return { ok: false, fieldErrors: parsed.error.flatten().fieldErrors };
  }

  const lead = await getOwnedLead(
    organization.id,
    parsed.data.leadId,
    user.id,
    membership.role,
  );
  if (!lead)
    return { ok: false, message: "Lead not found or not assigned to you" };

  const manager = membership.role === "OWNER" || membership.role === "ADMIN";
  const newPhone = parsed.data.phone?.trim() || null;
  if (!manager && newPhone && !/^\+?[0-9\s().-]{7,25}$/.test(newPhone))
    return { ok: false, message: "Enter a valid phone number" };
  await prisma.lead.update({
    where: { id: lead.id },
    // Owners and admins can set or clear any field. Telecallers and members never see the stored email and
    // phone, so a blank box means "leave it as it is", never "erase it".
    data: manager
      ? {
          name: parsed.data.name?.trim() || null,
          email: parsed.data.email?.trim() || null,
          phone: newPhone,
        }
      : {
          ...(parsed.data.name?.trim() ? { name: parsed.data.name.trim() } : {}),
          ...(parsed.data.email?.trim() ? { email: parsed.data.email.trim() } : {}),
          ...(newPhone ? { phone: newPhone } : {}),
        },
  });

  revalidatePath(`/dashboard/calls/${lead.id}`);
  revalidatePath("/dashboard/leads");
  return { ok: true };
}

const addNoteSchema = z.object({
  leadId: z.string().min(1),
  body: z.string().trim().min(1).max(2000),
});

/** A quick note not tied to a logged call — "spoke to their assistant, call back after 3pm". */
export async function addLeadNote(
  _prev: unknown,
  formData: FormData,
): Promise<ActionResult> {
  const { organization, user, membership } = await requireOrg();

  const parsed = addNoteSchema.safeParse({
    leadId: formData.get("leadId"),
    body: formData.get("body"),
  });
  if (!parsed.success) return { ok: false, message: "Note can't be empty" };

  const lead = await getOwnedLead(
    organization.id,
    parsed.data.leadId,
    user.id,
    membership.role,
  );
  if (!lead)
    return { ok: false, message: "Lead not found or not assigned to you" };

  await prisma.leadNote.create({
    data: {
      leadId: lead.id,
      organizationId: organization.id,
      authorId: user.id,
      body: parsed.data.body,
    },
  });

  revalidatePath(`/dashboard/calls/${lead.id}`);
  return { ok: true };
}
