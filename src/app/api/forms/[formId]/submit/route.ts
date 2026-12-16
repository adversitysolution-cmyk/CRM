import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { prisma } from "@/lib/db";
import { leadFormDefinitionSchema } from "@/lib/lead-form-definition";
import { validateLeadFormAnswers } from "@/lib/lead-form-submission";
import {
  FORM_CONFIRMATION_TTL_MS,
  formConfirmationUrl,
} from "@/lib/lead-form-confirmation";
import { sendMail } from "@/lib/mailer";
import { fireJourneyTriggers } from "@/lib/journeys/triggers";
import { assignUnowned } from "@/lib/lead-assignment";
import { escapeHtml } from "@/lib/html";
import { verifyFormTurnstile } from "@/lib/form-spam-protection";
import { buildFormEnquiry } from "@/lib/form-enquiry";
import { recordEnquiry } from "@/lib/product-finder-service";
import { recordWhatsAppOptIn } from "@/lib/whatsapp/opt-in";
import { getClientIp, rateLimit } from "@/lib/rate-limit";
import {
  hasTrustedMutationOrigin,
  PayloadTooLargeError,
  readRequestText,
} from "@/lib/request-security";
import { findStaffByRef } from "@/lib/staff-link";
import { logLeadEvent } from "@/lib/lead-events";
import { notify } from "@/lib/notifications";
import { issueScratchCard } from "@/lib/scratch-cards";
import { campaignToken } from "@/lib/campaign-delivery";

const MAX_BODY_BYTES = 64 * 1024;

function reply(body: unknown, status: number) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ formId: string }> },
) {
  const { formId } = await params;
  if (!hasTrustedMutationOrigin(request, process.env.APP_URL))
    return reply({ ok: false, message: "Invalid request." }, 403);
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return reply({ ok: false, message: "Invalid request." }, 415);
  let body: unknown;
  try {
    body = JSON.parse(await readRequestText(request, MAX_BODY_BYTES));
  } catch (error) {
    return reply(
      {
        ok: false,
        message:
          error instanceof PayloadTooLargeError
            ? "The submission is too large."
            : "Check your answers and try again.",
      },
      error instanceof PayloadTooLargeError ? 413 : 400,
    );
  }
  if (!body || typeof body !== "object" || Array.isArray(body))
    return reply({ ok: false, message: "Invalid request." }, 400);
  const payload = body as Record<string, unknown>;
  // A filled honeypot gets a neutral response so simple bots do not learn the rule.
  if (typeof payload.website === "string" && payload.website)
    return reply({ ok: true }, 200);
  const form = await prisma.leadForm.findUnique({
    where: { id: formId },
    select: {
      id: true,
      organizationId: true,
      kind: true,
      status: true,
      deletedAt: true,
      definition: true,
      destination: true,
      productTypeId: true,
      organization: { select: { name: true, timezone: true, subscriptionStatus: true } },
      source: {
        select: {
          id: true,
          name: true,
          active: true,
          pipelineId: true,
          defaultAssigneeId: true,
        },
      },
    },
  });
  if (
    !form ||
    form.deletedAt ||
    form.status !== "PUBLISHED" ||
    !form.source.active ||
    form.organization.subscriptionStatus === "SUSPENDED"
  ) {
    return reply(
      { ok: false, message: "This form is no longer accepting responses." },
      404,
    );
  }
  const definition = leadFormDefinitionSchema.safeParse(form.definition);
  if (!definition.success)
    return reply(
      { ok: false, message: "This form is temporarily unavailable." },
      503,
    );
  const validated = validateLeadFormAnswers(definition.data, payload.answers);
  if (!validated.ok)
    return reply(
      { ok: false, field: validated.field, message: validated.message },
      422,
    );
  const { emailNormalized, name, phone, answers, leadData } = validated.value;
  const ip = getClientIp(request);
  const limited = rateLimit(
    `form:${formId}:${ip === "unknown" ? emailNormalized : ip}`,
    10,
    15 * 60_000,
  );
  if (!limited.allowed)
    return reply(
      { ok: false, message: "Too many attempts. Please try again later." },
      429,
    );
  if (
    definition.data.spamProtection === "TURNSTILE" &&
    !(await verifyFormTurnstile(payload.turnstileToken))
  )
    return reply(
      {
        ok: false,
        field: "captcha",
        message: "Verification failed. Please try again.",
      },
      422,
    );
  // Did this person arrive by scanning one of this form's QR codes? Only a real code of this very form counts.
  const qrCode = typeof payload.qr === "string" && /^[a-z0-9]{4,40}$/.test(payload.qr) ? payload.qr : null;
  const qrChannel = qrCode
    ? await prisma.qrChannel.findFirst({
        where: { code: qrCode, formId: form.id, organizationId: form.organizationId },
        select: { id: true, name: true },
      })
    : null;
  // Did a salesperson send them? Their personal link carries a code, and a form may ask for a typed Staff ID. Either hands the lead to that person.
  const staff = await findStaffByRef(form.organizationId, payload.ref).catch(() => null);
  const staffOwner = staff?.available ? staff : null;

  // A form that sends answers to the Interested list: no lead, no pipeline, no automations. Just record what they want and answer on the spot.
  if (form.kind === "LEAD_CAPTURE" && form.destination === "INTERESTED") {
    const catalogueFields = form.productTypeId
      ? await prisma.customField.findMany({
          where: { organizationId: form.organizationId, entity: "PRODUCT", productTypeId: form.productTypeId, archivedAt: null },
          orderBy: [{ position: "asc" }, { createdAt: "asc" }],
          select: { key: true, label: true, variantOption: true },
        })
      : [];
    const mapped = buildFormEnquiry(
      definition.data.fields,
      answers,
      catalogueFields.map((field) => ({ key: field.key, label: field.label, kind: field.variantOption ? ("option" as const) : ("spec" as const) })),
    );
    const outcome = await recordEnquiry({
      organization: { id: form.organizationId, name: form.organization.name, timezone: form.organization.timezone },
      input: {
        channelId: qrChannel?.id ?? null,
        formId: form.id,
        source: qrChannel ? "QR" : "FORM",
        typeId: form.productTypeId,
        selections: mapped.selections,
        other: mapped.other,
        name: name ?? "",
        email: emailNormalized,
        phone: phone ?? "",
        consent: mapped.consent,
      },
    });
    if (!outcome.ok) return reply({ ok: false, message: outcome.message }, 422);
    revalidatePath("/dashboard/interested");
    return reply({ ok: true, interested: outcome.result }, 201);
  }

  if (form.kind !== "LEAD_CAPTURE") {
    if (form.kind === "SIGNUP" && answers.consent !== true)
      return reply(
        {
          ok: false,
          field: "consent",
          message: "Please agree to receive marketing emails.",
        },
        422,
      );
    let submission: { id: string; submittedAt: Date };
    let created = true;
    try {
      submission = await prisma.leadFormSubmission.create({
        data: {
          formId,
          emailNormalized,
          answers,
          status: "PENDING_CONFIRMATION",
        },
        select: { id: true, submittedAt: true },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        created = false;
        const existing = await prisma.leadFormSubmission.findUnique({
          where: { formId_emailNormalized: { formId, emailNormalized } },
          select: { id: true, status: true, submittedAt: true },
        });
        if (!existing) return reply({ ok: true }, 200);
        const consent = await prisma.emailConsent.findUnique({
          where: {
            organizationId_emailNormalized: {
              organizationId: form.organizationId,
              emailNormalized,
            },
          },
          select: { status: true },
        });
        if (
          (existing.status === "PENDING_CONFIRMATION" &&
            Date.now() - existing.submittedAt.getTime() <
              FORM_CONFIRMATION_TTL_MS) ||
          (existing.status === "CONFIRMED" &&
            consent?.status ===
              (form.kind === "SIGNUP" ? "SUBSCRIBED" : "UNSUBSCRIBED"))
        )
          return reply({ ok: true }, 200);
        const refreshed = await prisma.leadFormSubmission.updateMany({
          where: {
            id: existing.id,
            status: existing.status,
            submittedAt: existing.submittedAt,
          },
          data: {
            answers,
            status: "PENDING_CONFIRMATION",
            submittedAt: new Date(),
          },
        });
        if (!refreshed.count) return reply({ ok: true }, 200);
        const current = await prisma.leadFormSubmission.findUnique({
          where: { id: existing.id },
          select: { id: true, submittedAt: true },
        });
        if (!current) return reply({ ok: true }, 200);
        submission = current;
      } else {
        console.error("form_confirmation_request_failed", { formId, error });
        return reply(
          {
            ok: false,
            message: "We couldn’t save your request. Please try again.",
          },
          500,
        );
      }
    }
    const confirmationUrl = formConfirmationUrl(
      submission.id,
      form.kind,
      emailNormalized,
      submission.submittedAt,
    );
    const signup = form.kind === "SIGNUP";
    const action = signup ? "Confirm email sign-up" : "Confirm unsubscribe";
    const result = await sendMail({
      to: emailNormalized,
      subject: `${action} · ${form.organization.name}`,
      text: `${action} for ${form.organization.name}: ${confirmationUrl}\n\nThis link expires in 48 hours. If you did not request this, ignore this email.`,
      html: `<div style="font:15px/1.6 Arial,sans-serif;color:#171717;max-width:540px;margin:auto"><h1 style="font-size:24px">${escapeHtml(action)}</h1><p>Confirm your ${signup ? "subscription to" : "unsubscribe request for"} ${escapeHtml(form.organization.name)}.</p><p><a href="${escapeHtml(confirmationUrl)}" style="display:inline-block;background:#171717;color:#fff;padding:12px 18px;border-radius:9px;text-decoration:none">${escapeHtml(action)}</a></p><p>This link expires in 48 hours. If you did not request this, ignore this email.</p></div>`,
    });
    if (!result.ok) {
      if (created)
        await prisma.leadFormSubmission.deleteMany({
          where: { id: submission.id, status: "PENDING_CONFIRMATION" },
        });
      else
        await prisma.leadFormSubmission.updateMany({
          where: { id: submission.id, status: "PENDING_CONFIRMATION" },
          data: { status: "REJECTED" },
        });
      return reply(
        {
          ok: false,
          message:
            "We couldn’t send a confirmation email. Please try again later.",
        },
        503,
      );
    }
    revalidatePath("/dashboard/forms");
    return reply({ ok: true }, 201);
  }
  let createdLeadId: string | null = null;
  let entryPipelineId: string | null = null;
  try {
    const [stage, duplicate] = await Promise.all([
      // No pipeline chosen for this form: the lead waits outside every pipeline until someone adds it.
      form.source.pipelineId
        ? prisma.pipelineStage.findFirst({
            where: { pipelineId: form.source.pipelineId, isEntryStage: true },
            select: { id: true, pipelineId: true },
          })
        : Promise.resolve(null),
      prisma.lead.findFirst({
        where: {
          organizationId: form.organizationId,
          AND: [{ OR: [{ stageId: null }, { pipelineStage: { isWonStage: false, isLostStage: false } }] }],
          OR: [
            { email: { equals: emailNormalized, mode: "insensitive" } },
            ...(phone ? [{ phone }] : []),
          ],
        },
        orderBy: { receivedAt: "asc" },
        select: { id: true },
      }),
    ]);
    entryPipelineId = stage?.pipelineId ?? null;
    await prisma.$transaction(
      async (tx) => {
        const current = await tx.leadForm.findUnique({
          where: { id: formId },
          select: {
            status: true,
            deletedAt: true,
            kind: true,
            source: { select: { active: true } },
            organization: { select: { subscriptionStatus: true } },
          },
        });
        if (
          !current ||
          current.deletedAt ||
          current.status !== "PUBLISHED" ||
          current.kind !== "LEAD_CAPTURE" ||
          !current.source.active ||
          current.organization.subscriptionStatus === "SUSPENDED"
        )
          throw new Error("FORM_CLOSED");

        // The unique (formId, emailNormalized) constraint wins concurrent submissions.
        const submission = await tx.leadFormSubmission.create({
          data: {
            formId,
            emailNormalized,
            answers,
            status: "RECEIVED",
          },
          select: { id: true },
        });
        const lead = await tx.lead.create({
          data: {
            organizationId: form.organizationId,
            sourceId: form.source.id,
            sourceType: "FORM",
            sourceName: form.source.name,
            name,
            email: emailNormalized,
            phone,
            data: { ...leadData, ...(qrChannel ? { qr_code: qrChannel.name } : {}), ...(staff ? { staff_ref: staff.name } : {}) },
            possibleDuplicateOfId: duplicate?.id ?? null,
            ...(stage
              ? { pipelineId: stage.pipelineId, stageId: stage.id }
              : {}),
            ...(staffOwner
              ? { assignedToId: staffOwner.userId, assignedAt: new Date() }
              : form.source.defaultAssigneeId
                ? {
                    assignedToId: form.source.defaultAssigneeId,
                    assignedAt: new Date(),
                  }
                : {}),
          },
          select: { id: true },
        });
        await tx.leadFormSubmission.update({
          where: { id: submission.id },
          data: { leadId: lead.id },
        });
        createdLeadId = lead.id;
        // An enquiry is not marketing permission. Confirmation can upgrade this
        // address in the later sign-up stage, but capture alone cannot do it.
        await tx.emailConsent.upsert({
          where: {
            organizationId_emailNormalized: {
              organizationId: form.organizationId,
              emailNormalized,
            },
          },
          create: {
            organizationId: form.organizationId,
            emailNormalized,
            status: "PENDING",
            sourceFormId: formId,
          },
          update: {},
        });
        await tx.leadSource.update({
          where: { id: form.source.id },
          data: { lastLeadAt: new Date() },
        });
      },
      { timeout: 60_000 },
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return reply(
        {
          ok: false,
          field: "email",
          message: "This email has already submitted this form.",
        },
        409,
      );
    }
    if (error instanceof Error && error.message === "FORM_CLOSED")
      return reply(
        { ok: false, message: "This form is no longer accepting responses." },
        404,
      );
    console.error("form_submission_failed", { formId, error });
    return reply(
      {
        ok: false,
        message: "We couldn’t save your response. Please try again.",
      },
      500,
    );
  }
  // A ticked "message me on WhatsApp" box is permission to use WhatsApp for this phone number. It is recorded, never assumed.
  if (answers.whatsapp_optin === true && phone) {
    await recordWhatsAppOptIn({ organizationId: form.organizationId, phone, timezone: form.organization.timezone, source: `form:${formId}` }).catch(() => undefined);
  }
  if (createdLeadId && staffOwner) {
    await logLeadEvent({ organizationId: form.organizationId, leadId: createdLeadId, type: "ASSIGNED", ownerId: staffOwner.userId, summary: `Assigned to ${staffOwner.name}: the customer came through their link or Staff ID` }).catch(() => undefined);
    await notify({ recipientId: staffOwner.userId, organizationId: form.organizationId, type: "LEAD_ASSIGNED", priority: "IMPORTANT", title: "Your customer filled the form", body: `${name ?? "A customer"} came through your link. They are your lead.`, href: `/dashboard/calls/${createdLeadId}`, dedupeKey: `staff-ref:${createdLeadId}` }).catch(() => undefined);
  }
  if (createdLeadId) {
    await assignUnowned(form.organizationId, [createdLeadId]).catch((error) => console.error("auto_assign_failed", error));
    // Journey enrolment never decides whether the enquiry was received, so it runs after the visitor has their reply.
    const leadId = createdLeadId;
    const enroll = () =>
      fireJourneyTriggers([
        { type: "form", organizationId: form.organizationId, leadId, formId },
        { type: "new_lead", organizationId: form.organizationId, leadId, sourceId: form.source.id, pipelineId: entryPipelineId },
      ]);
    try {
      after(enroll);
    } catch {
      await enroll(); // not inside a web request (for example in a test)
    }
  }
  // A customer who registers with a phone number gets their scratch card for the active campaign, if there is one. A failure here
  // never undoes the registration: they can still be helped at the counter.
  let scratchCard: { url: string } | null = null;
  if (createdLeadId) {
    const card = await issueScratchCard({
      organizationId: form.organizationId,
      leadId: createdLeadId,
      phone,
    }).catch((error) => {
      console.error("scratch_card_issue_failed", error);
      return null;
    });
    if (card)
      scratchCard = {
        url: `/sc/${card.id}?token=${campaignToken("scratch-view", card.id)}`,
      };
  }
  revalidatePath("/dashboard/forms");
  revalidatePath("/dashboard/leads");
  revalidatePath("/dashboard/sources");
  revalidatePath("/dashboard/scratch-cards");
  return reply({ ok: true, scratchCard }, 201);
}
