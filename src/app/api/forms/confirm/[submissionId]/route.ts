import { prisma } from "@/lib/db";
import { fireJourneyTriggers } from "@/lib/journeys/triggers";
import { assignUnowned } from "@/lib/lead-assignment";
import { escapeHtml } from "@/lib/html";
import {
  FORM_CONFIRMATION_TTL_MS,
  validFormConfirmationToken,
} from "@/lib/lead-form-confirmation";

function page(title: string, body: string, status = 200) {
  return new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title></head><body style="margin:0;padding:40px 16px;background:#f7f5f0;color:#171717;font:15px/1.6 Arial,sans-serif"><main style="max-width:480px;margin:auto;padding:32px;background:white;border:1px solid #e2dfd8;border-radius:20px;box-shadow:0 16px 40px -30px #171717"><h1 style="font-size:25px;line-height:1.2">${escapeHtml(title)}</h1>${body}</main></body></html>`,
    {
      status,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store, private",
        "Content-Security-Policy":
          "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'",
      },
    },
  );
}

async function resolve(request: Request, submissionId: string) {
  const token = new URL(request.url).searchParams.get("token") ?? "";
  const submission = await prisma.leadFormSubmission.findUnique({
    where: { id: submissionId },
    select: {
      id: true,
      status: true,
      leadId: true,
      submittedAt: true,
      emailNormalized: true,
      answers: true,
      form: {
        select: {
          id: true,
          kind: true,
          deletedAt: true,
          organizationId: true,
          organization: { select: { name: true } },
          source: {
            select: {
              id: true,
              name: true,
              pipelineId: true,
              defaultAssigneeId: true,
            },
          },
        },
      },
    },
  });
  if (
    !submission ||
    submission.form.kind === "LEAD_CAPTURE" ||
    (submission.form.kind === "SIGNUP" && submission.form.deletedAt) ||
    !validFormConfirmationToken(
      submission.id,
      submission.form.kind,
      submission.emailNormalized,
      submission.submittedAt,
      token,
    )
  )
    return null;
  return { submission, token };
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ submissionId: string }> },
) {
  const { submissionId } = await params;
  const resolved = await resolve(request, submissionId);
  if (!resolved)
    return page(
      "Link not found",
      "<p>This confirmation link is invalid.</p>",
      404,
    );
  const { submission, token } = resolved;
  const signup = submission.form.kind === "SIGNUP";
  if (submission.status === "CONFIRMED")
    return page(
      "Already confirmed",
      "<p>This request has already been confirmed.</p>",
    );
  if (
    submission.status !== "PENDING_CONFIRMATION" ||
    Date.now() - submission.submittedAt.getTime() > FORM_CONFIRMATION_TTL_MS
  )
    return page(
      "Link expired",
      "<p>This confirmation link has expired.</p>",
      410,
    );
  const title = signup ? "Confirm your email sign-up" : "Confirm unsubscribe";
  return page(
    title,
    `<p>${signup ? "Receive marketing emails from" : "Stop receiving marketing emails from"} <strong>${escapeHtml(submission.form.organization.name)}</strong>.</p><form method="post" action="/api/forms/confirm/${encodeURIComponent(submissionId)}?token=${token}"><button style="cursor:pointer;border:0;border-radius:10px;background:#171717;color:#fff;padding:12px 20px;font-weight:600">${escapeHtml(title)}</button></form>`,
  );
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ submissionId: string }> },
) {
  const { submissionId } = await params;
  const resolved = await resolve(request, submissionId);
  if (!resolved)
    return page(
      "Link not found",
      "<p>This confirmation link is invalid.</p>",
      404,
    );
  const { submission } = resolved;
  const signup = submission.form.kind === "SIGNUP";
  if (submission.status === "CONFIRMED")
    return page(
      "Already confirmed",
      "<p>This request has already been confirmed.</p>",
    );
  if (
    submission.status !== "PENDING_CONFIRMATION" ||
    Date.now() - submission.submittedAt.getTime() > FORM_CONFIRMATION_TTL_MS
  )
    return page(
      "Link expired",
      "<p>This confirmation link has expired.</p>",
      410,
    );

  const answers = submission.answers as Record<string, unknown>;
  const name = typeof answers.name === "string" ? answers.name : null;
  const phone = typeof answers.phone === "string" ? answers.phone : null;
  // A sign-up joins a pipeline only if its form was pointed at one; otherwise it waits in the Leads list.
  const stage = signup && submission.form.source.pipelineId
    ? await prisma.pipelineStage.findFirst({
        where: {
          pipelineId: submission.form.source.pipelineId,
          isEntryStage: true,
        },
        select: { id: true, pipelineId: true },
      })
    : null;
  let newLeadId: string | null = null;
  try {
    const confirmed = await prisma.$transaction(
      async (tx) => {
        if (signup) {
          const available = await tx.leadForm.findFirst({
            where: { id: submission.form.id, deletedAt: null },
            select: { id: true },
          });
          if (!available) return "CLOSED" as const;
        }
        const claim = await tx.leadFormSubmission.updateMany({
          where: {
            id: submission.id,
            status: "PENDING_CONFIRMATION",
            submittedAt: {
              gte: new Date(Date.now() - FORM_CONFIRMATION_TTL_MS),
            },
          },
          data: { status: "CONFIRMED" },
        });
        if (!claim.count) return "ALREADY_PROCESSED" as const;
        const key = {
          organizationId: submission.form.organizationId,
          emailNormalized: submission.emailNormalized,
        };
        if (signup) {
          if (!submission.leadId) {
            const duplicate = await tx.lead.findFirst({
              where: {
                organizationId: submission.form.organizationId,
                email: {
                  equals: submission.emailNormalized,
                  mode: "insensitive",
                },
              },
              select: { id: true },
            });
            const lead = await tx.lead.create({
              data: {
                organizationId: submission.form.organizationId,
                sourceId: submission.form.source.id,
                sourceType: "FORM",
                sourceName: submission.form.source.name,
                name,
                email: submission.emailNormalized,
                phone,
                data: {},
                possibleDuplicateOfId: duplicate?.id ?? null,
                ...(stage
                  ? { pipelineId: stage.pipelineId, stageId: stage.id }
                  : {}),
                ...(submission.form.source.defaultAssigneeId
                  ? {
                      assignedToId: submission.form.source.defaultAssigneeId,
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
            newLeadId = lead.id;
            await tx.leadSource.update({
              where: { id: submission.form.source.id },
              data: { lastLeadAt: new Date() },
            });
          }
          await tx.campaignSuppression.deleteMany({ where: key });
        } else {
          await tx.campaignSuppression.upsert({
            where: { organizationId_emailNormalized: key },
            create: { ...key, reason: "UNSUBSCRIBED" },
            update: { reason: "UNSUBSCRIBED" },
          });
        }
        await tx.emailConsent.upsert({
          where: { organizationId_emailNormalized: key },
          create: {
            ...key,
            status: signup ? "SUBSCRIBED" : "UNSUBSCRIBED",
            sourceFormId: submission.form.id,
            confirmedAt: new Date(),
          },
          update: {
            status: signup ? "SUBSCRIBED" : "UNSUBSCRIBED",
            sourceFormId: submission.form.id,
            confirmedAt: new Date(),
          },
        });
        return "CONFIRMED" as const;
      },
      { timeout: 60_000 },
    );
    if (confirmed === "CLOSED")
      return page(
        "Form closed",
        "<p>This sign-up form is no longer available.</p>",
        410,
      );
    if (confirmed === "ALREADY_PROCESSED")
      return page(
        "Already confirmed",
        "<p>This request has already been processed.</p>",
      );
  } catch (error) {
    console.error("form_confirmation_failed", { submissionId, error });
    return page("Could not confirm", "<p>Please try this link again.</p>", 500);
  }
  if (newLeadId) {
    await assignUnowned(submission.form.organizationId, [newLeadId]).catch((error) => console.error("auto_assign_failed", error));
    await fireJourneyTriggers([
      { type: "form", organizationId: submission.form.organizationId, leadId: newLeadId, formId: submission.form.id },
      { type: "new_lead", organizationId: submission.form.organizationId, leadId: newLeadId, sourceId: submission.form.source.id, pipelineId: stage?.pipelineId ?? null },
    ]);
  }
  return signup
    ? page("You’re subscribed", "<p>Your email sign-up is confirmed.</p>")
    : page(
        "You’re unsubscribed",
        "<p>You will no longer receive marketing emails from this workspace.</p>",
      );
}
