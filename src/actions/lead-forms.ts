"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireOrg } from "@/lib/auth";
import {
  defaultLeadFormDefinition,
  interestedFormDefinition,
  leadFormDefinitionSchema,
  leadFormKindSchema,
  type LeadFormDefinition,
} from "@/lib/lead-form-definition";
import type { ActionResult } from "@/actions/auth";
import { archiveLeadForm } from "@/lib/lead-form-lifecycle";
import { generateChannelCode } from "@/lib/product-finder-service";
import { ImageError } from "@/lib/storage/image";
import { deleteStoredFile, saveImage } from "@/lib/stored-files";

function canManage(role: string) {
  return role === "OWNER" || role === "ADMIN";
}

export async function createLeadForm(input: {
  name: string;
  kind: string;
  /** Where answers go. Only lead-capture forms can send them to the Interested list. */
  destination?: string;
  productTypeId?: string | null;
  /** Make a QR code that opens this form. */
  qr?: boolean;
}): Promise<ActionResult<{ id: string }>> {
  const { organization, membership, user } = await requireOrg();
  if (!canManage(membership.role))
    return { ok: false, message: "Only owners and admins can manage forms" };
  const name = input.name.trim();
  const kind = leadFormKindSchema.safeParse(input.kind);
  if (!name || name.length > 120 || !kind.success)
    return {
      ok: false,
      message: "Enter a form name of 120 characters or fewer",
    };
  const existing = await prisma.leadForm.findFirst({
    where: {
      organizationId: organization.id,
      deletedAt: null,
      name: { equals: name, mode: "insensitive" },
    },
    select: { id: true },
  });
  if (existing)
    return { ok: false, message: "A form with this name already exists" };
  const interested = kind.data === "LEAD_CAPTURE" && input.destination === "INTERESTED";
  const productType =
    interested && input.productTypeId
      ? await prisma.productType.findFirst({ where: { id: input.productTypeId, organizationId: organization.id }, select: { id: true } })
      : null;
  const baseDefinition = defaultLeadFormDefinition(kind.data, organization.name);
  // New public forms get a bot check when the server has Turnstile configured. Forms that already exist keep their setting.
  if (process.env.TURNSTILE_SITE_KEY && process.env.TURNSTILE_SECRET_KEY) baseDefinition.spamProtection = "TURNSTILE";
  const form = await prisma.$transaction(async (tx) => {
    const source = await tx.leadSource.create({
      data: {
        organizationId: organization.id,
        name,
        type: "FORM",
        active: false,
        token: randomBytes(32).toString("hex"),
      },
      select: { id: true },
    });
    const created = await tx.leadForm.create({
      data: {
        organizationId: organization.id,
        sourceId: source.id,
        name,
        kind: kind.data,
        destination: interested ? "INTERESTED" : "LEADS",
        productTypeId: productType?.id ?? null,
        definition: interested ? interestedFormDefinition(baseDefinition, organization.name) : baseDefinition,
      },
      select: { id: true },
    });
    if (input.qr) await tx.qrChannel.create({ data: { organizationId: organization.id, name: `${name} QR`, formId: created.id, code: generateChannelCode(), createdById: user.id } });
    return created;
  });
  revalidatePath("/dashboard/forms");
  revalidatePath("/dashboard/sources");
  revalidatePath("/dashboard/qr");
  return { ok: true, data: { id: form.id } };
}

export async function saveLeadFormDefinition(
  formId: string,
  input: LeadFormDefinition,
): Promise<ActionResult> {
  const { organization, membership } = await requireOrg();
  if (!canManage(membership.role))
    return { ok: false, message: "Only owners and admins can manage forms" };
  const parsed = leadFormDefinitionSchema.safeParse(input);
  if (!parsed.success)
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Check the form fields",
    };
  const result = await prisma.leadForm.updateMany({
    where: {
      id: formId,
      organizationId: organization.id,
      status: "DRAFT",
      deletedAt: null,
    },
    data: { definition: parsed.data },
  });
  if (!result.count) return { ok: false, message: "Editable form not found" };
  revalidatePath(`/dashboard/forms/${formId}`);
  revalidatePath("/dashboard/forms");
  return { ok: true };
}

/**
 * Chooses whether new leads from this form join a pipeline by themselves. `null` (the default) keeps
 * them waiting in the Leads list until someone adds them; otherwise they start in that pipeline's first stage.
 */
export async function setLeadFormPipeline(
  formId: string,
  pipelineId: string | null,
): Promise<ActionResult<{ pipelineName: string | null }>> {
  const { organization, membership } = await requireOrg();
  if (!canManage(membership.role))
    return { ok: false, message: "Only owners and admins can manage forms" };
  const [form, pipeline] = await Promise.all([
    prisma.leadForm.findFirst({
      where: { id: formId, organizationId: organization.id, deletedAt: null },
      select: { sourceId: true },
    }),
    pipelineId
      ? prisma.pipeline.findFirst({
          where: { id: pipelineId, organizationId: organization.id },
          select: { id: true, name: true },
        })
      : Promise.resolve(null),
  ]);
  if (!form) return { ok: false, message: "Form not found" };
  if (pipelineId && !pipeline) return { ok: false, message: "Choose a valid pipeline" };
  await prisma.leadSource.update({
    where: { id: form.sourceId },
    data: { pipelineId: pipeline?.id ?? null },
  });
  return { ok: true, data: { pipelineName: pipeline?.name ?? null } };
}

export async function uploadLeadFormAsset(
  formId: string,
  kind: "LOGO" | "HERO" | "INLINE",
  input: FormData,
): Promise<ActionResult> {
  const { organization, membership } = await requireOrg();
  if (!canManage(membership.role))
    return { ok: false, message: "Only owners and admins can manage forms" };
  if (kind !== "LOGO" && kind !== "HERO" && kind !== "INLINE")
    return { ok: false, message: "Invalid image slot" };
  const form = await prisma.leadForm.findFirst({
    where: {
      id: formId,
      organizationId: organization.id,
      status: "DRAFT",
      deletedAt: null,
    },
    select: { id: true },
  });
  if (!form) return { ok: false, message: "Editable form not found" };
  const file = input.get("image");
  if (!(file instanceof File) || file.size === 0 || file.size > 1_500_000)
    return {
      ok: false,
      message: "Choose a PNG, JPEG, or WebP image under 1.5 MB",
    };
  let stored;
  try {
    stored = await saveImage(organization.id, Buffer.from(await file.arrayBuffer()));
  } catch (error) {
    if (error instanceof ImageError) return { ok: false, message: error.message };
    throw error;
  }
  const previous = await prisma.leadFormAsset.findUnique({
    where: { formId_kind: { formId, kind } },
    select: { fileId: true },
  });
  await prisma.leadFormAsset.upsert({
    where: { formId_kind: { formId, kind } },
    create: { formId, kind, mimeType: stored.mimeType, fileId: stored.id },
    update: { mimeType: stored.mimeType, data: null, fileId: stored.id, createdAt: new Date() },
  });
  if (previous?.fileId) await deleteStoredFile(previous.fileId);
  revalidatePath(`/dashboard/forms/${formId}`);
  return { ok: true };
}

export async function removeLeadFormAsset(
  formId: string,
  kind: "LOGO" | "HERO" | "INLINE",
): Promise<ActionResult> {
  const { organization, membership } = await requireOrg();
  if (!canManage(membership.role))
    return { ok: false, message: "Only owners and admins can manage forms" };
  const form = await prisma.leadForm.findFirst({
    where: {
      id: formId,
      organizationId: organization.id,
      status: "DRAFT",
      deletedAt: null,
    },
    select: { id: true },
  });
  if (!form) return { ok: false, message: "Editable form not found" };
  const existing = await prisma.leadFormAsset.findUnique({
    where: { formId_kind: { formId, kind } },
    select: { fileId: true },
  });
  await prisma.leadFormAsset.deleteMany({ where: { formId, kind } });
  if (existing?.fileId) await deleteStoredFile(existing.fileId);
  revalidatePath(`/dashboard/forms/${formId}`);
  return { ok: true };
}

export async function changeLeadFormStatus(
  formId: string,
  next: "PUBLISHED" | "PAUSED" | "DRAFT",
): Promise<ActionResult> {
  const { organization, membership } = await requireOrg();
  if (!canManage(membership.role))
    return { ok: false, message: "Only owners and admins can manage forms" };
  const form = await prisma.leadForm.findFirst({
    where: { id: formId, organizationId: organization.id, deletedAt: null },
    select: {
      id: true,
      sourceId: true,
      kind: true,
      status: true,
      definition: true,
      publishedAt: true,
    },
  });
  if (!form) return { ok: false, message: "Form not found" };
  if (next === "PUBLISHED") {
    const parsed = leadFormDefinitionSchema.safeParse(form.definition);
    if (!parsed.success)
      return {
        ok: false,
        message: "Save a valid form design before publishing",
      };
    if (
      form.kind === "SIGNUP" &&
      !parsed.data.fields.some(
        (field) =>
          field.key === "consent" &&
          field.type === "CHECKBOX" &&
          field.required,
      )
    )
      return {
        ok: false,
        message: "Add a required marketing consent checkbox before publishing",
      };
    if (parsed.data.privacy.enabled) {
      try {
        const url = new URL(parsed.data.privacy.policyUrl);
        if (url.protocol !== "https:") throw new Error("invalid");
      } catch {
        return {
          ok: false,
          message: "Add an HTTPS privacy notice link before publishing",
        };
      }
    }
    if (
      parsed.data.spamProtection === "TURNSTILE" &&
      (!process.env.TURNSTILE_SITE_KEY || !process.env.TURNSTILE_SECRET_KEY)
    )
      return {
        ok: false,
        message: "Configure Turnstile site and secret keys before publishing",
      };
  }
  if (next === "PAUSED" && form.status !== "PUBLISHED")
    return { ok: false, message: "Only a published form can be paused" };
  if (next === "DRAFT" && form.status === "DRAFT") return { ok: true };
  const changed = await prisma.$transaction(async (tx) => {
    const updated = await tx.leadForm.updateMany({
      where: { id: form.id, organizationId: organization.id, deletedAt: null },
      data: {
        status: next,
        ...(next === "PUBLISHED" && !form.publishedAt
          ? { publishedAt: new Date() }
          : {}),
      },
    });
    if (!updated.count) return false;
    await tx.leadSource.update({
      where: { id: form.sourceId },
      data: { active: next === "PUBLISHED" },
    });
    return true;
  });
  if (!changed) return { ok: false, message: "Form not found" };
  revalidatePath(`/dashboard/forms/${formId}`);
  revalidatePath("/dashboard/forms");
  revalidatePath("/dashboard/sources");
  revalidatePath(`/f/${formId}`);
  return { ok: true };
}

export async function deleteLeadForm(formId: string): Promise<ActionResult> {
  const { organization, membership } = await requireOrg();
  if (!canManage(membership.role))
    return { ok: false, message: "Only owners and admins can manage forms" };
  const archived = await archiveLeadForm(organization.id, formId);
  if (!archived) return { ok: false, message: "Form not found" };
  revalidatePath("/dashboard/forms");
  revalidatePath("/dashboard/sources");
  revalidatePath(`/dashboard/forms/${formId}`);
  revalidatePath(`/f/${formId}`);
  return { ok: true };
}

/**
 * Chooses where a form's answers go: into Leads, or onto the Interested list (not leads, no pipeline, never called). For the Interested
 * list a product type can be chosen, which is what lets the form check stock. This saves at once and only affects new submissions.
 */
export async function setLeadFormRouting(
  formId: string,
  input: { destination: "LEADS" | "INTERESTED"; productTypeId: string | null },
): Promise<ActionResult> {
  const { organization, membership } = await requireOrg();
  if (!canManage(membership.role))
    return { ok: false, message: "Only owners and admins can manage forms" };
  const form = await prisma.leadForm.findFirst({ where: { id: formId, organizationId: organization.id, deletedAt: null }, select: { kind: true } });
  if (!form) return { ok: false, message: "Form not found" };
  if (form.kind !== "LEAD_CAPTURE" && input.destination === "INTERESTED")
    return { ok: false, message: "Only lead-capture forms can send answers to the Interested list" };
  const type =
    input.destination === "INTERESTED" && input.productTypeId
      ? await prisma.productType.findFirst({ where: { id: input.productTypeId, organizationId: organization.id }, select: { id: true } })
      : null;
  if (input.destination === "INTERESTED" && input.productTypeId && !type) return { ok: false, message: "That product type was not found" };
  await prisma.leadForm.update({ where: { id: formId }, data: { destination: input.destination, productTypeId: type?.id ?? null } });
  revalidatePath(`/dashboard/forms/${formId}`);
  revalidatePath("/dashboard/forms");
  return { ok: true };
}

/** Turns the QR code for a form on or off. The address of a QR code never changes, so turning it off and on again keeps printed posters working. */
export async function setLeadFormQr(formId: string, enabled: boolean): Promise<ActionResult<{ channelId: string | null }>> {
  const { organization, membership, user } = await requireOrg();
  if (!canManage(membership.role))
    return { ok: false, message: "Only owners and admins can manage forms" };
  const form = await prisma.leadForm.findFirst({ where: { id: formId, organizationId: organization.id, deletedAt: null }, select: { id: true, name: true } });
  if (!form) return { ok: false, message: "Form not found" };
  const existing = await prisma.qrChannel.findFirst({ where: { formId, organizationId: organization.id }, orderBy: { createdAt: "asc" }, select: { id: true } });
  let channelId = existing?.id ?? null;
  if (existing) await prisma.qrChannel.update({ where: { id: existing.id }, data: { status: enabled ? "ACTIVE" : "PAUSED" } });
  else if (enabled) {
    for (let attempt = 0; attempt < 5 && !channelId; attempt++) {
      try {
        channelId = (await prisma.qrChannel.create({ data: { organizationId: organization.id, name: `${form.name} QR`, formId, code: generateChannelCode(), createdById: user.id }, select: { id: true } })).id;
      } catch (error) {
        if (!(error instanceof Error) || !error.message.includes("Unique constraint")) throw error;
      }
    }
    if (!channelId) return { ok: false, message: "Could not make a QR code. Try again" };
  }
  revalidatePath(`/dashboard/forms/${formId}`);
  revalidatePath("/dashboard/qr");
  return { ok: true, data: { channelId } };
}
