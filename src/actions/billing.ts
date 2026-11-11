"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requireOrg } from "@/lib/auth";
import { requireSuperAdmin } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";
import { notifyOrganizationRoles } from "@/lib/notifications";
import type { ActionResult } from "@/actions/auth";

export async function reportSubscriptionPayment(
  _prev: unknown,
  formData: FormData,
): Promise<ActionResult> {
  const { organization, membership } = await requireOrg();
  if (membership.role !== "OWNER")
    return { ok: false, message: "Owner access required" };
  const parsed = z
    .object({
      invoiceId: z.string().min(1),
      reference: z.string().trim().min(3).max(120),
    })
    .safeParse({
      invoiceId: formData.get("invoiceId"),
      reference: formData.get("reference"),
    });
  if (!parsed.success)
    return { ok: false, message: "Enter a valid payment reference" };
  const invoice = await prisma.subscriptionInvoice.findFirst({
    where: {
      id: parsed.data.invoiceId,
      organizationId: organization.id,
      status: "DUE",
    },
  });
  if (!invoice) return { ok: false, message: "Invoice is not available" };
  await prisma.$transaction(async (tx) => {
    await tx.subscriptionInvoice.update({
      where: { id: invoice.id },
      data: {
        status: "PAYMENT_REPORTED",
        paymentReference: parsed.data.reference,
        paymentReportedAt: new Date(),
      },
    });
    const admins = await tx.user.findMany({
      where: { isSuperAdmin: true, active: true },
      select: { id: true },
    });
    await tx.notification.createMany({
      data: admins.map(({ id }) => ({
        recipientId: id,
        type: "SUBSCRIPTION_PAYMENT_REPORTED",
        priority: "IMPORTANT" as const,
        title: "Subscription payment reported",
        body: `${organization.name} reported payment for ${invoice.number}. Reference: ${parsed.data.reference}.`,
        href: "/admin/payments",
        dedupeKey: `invoice-payment-reported:${invoice.id}:${id}`,
      })),
      skipDuplicates: true,
    });
  });
  revalidatePath("/dashboard/billing");
  revalidatePath("/admin/payments");
  return { ok: true };
}

export async function createSubscriptionInvoice(formData: FormData) {
  await requireSuperAdmin();
  const parsed = z
    .object({
      organizationId: z.string().min(1),
      amount: z.coerce.number().positive(),
      days: z.coerce.number().int().min(1).max(730),
    })
    .safeParse({
      organizationId: formData.get("organizationId"),
      amount: formData.get("amount"),
      days: formData.get("days"),
    });
  if (!parsed.success) return;
  const org = await prisma.organization.findUniqueOrThrow({
    where: { id: parsed.data.organizationId },
  });
  const start =
    org.subscriptionEndsAt && org.subscriptionEndsAt > new Date()
      ? org.subscriptionEndsAt
      : new Date();
  const end = new Date(start.getTime() + parsed.data.days * 86_400_000);
  const count = await prisma.subscriptionInvoice.count();
  await prisma.$transaction(async (tx) => {
    const invoice = await tx.subscriptionInvoice.create({
      data: {
        organizationId: org.id,
        number: `LH-${String(count + 1).padStart(6, "0")}`,
        plan: org.plan,
        amount: parsed.data.amount,
        dueAt: start,
        periodStart: start,
        periodEnd: end,
      },
    });
    await notifyOrganizationRoles(tx, org.id, ["OWNER"], {
      type: "SUBSCRIPTION_INVOICE_ISSUED",
      priority: "IMPORTANT",
      title: "Renewal invoice ready",
      body: `${invoice.number} for ${invoice.plan} is due on ${invoice.dueAt.toLocaleDateString("en-IN")}.`,
      href: "/dashboard/billing",
      dedupeKey: `invoice-issued:${invoice.id}`,
    });
  });
  revalidatePath("/admin/payments");
  revalidatePath("/dashboard/billing");
}

export async function markSubscriptionInvoicePaid(formData: FormData) {
  const admin = await requireSuperAdmin();
  const id = String(formData.get("invoiceId") || "");
  const invoice = await prisma.subscriptionInvoice.findUnique({
    where: { id },
    include: { organization: true },
  });
  if (!invoice || invoice.status !== "PAYMENT_REPORTED") return;
  await prisma.$transaction(async (tx) => {
    await tx.subscriptionInvoice.update({
      where: { id },
      data: { status: "PAID", paidAt: new Date(), recordedById: admin.id },
    });
    await tx.organization.update({
      where: { id: invoice.organizationId },
      data: {
        subscriptionStatus: "ACTIVE",
        subscriptionStartedAt: invoice.periodStart,
        subscriptionEndsAt: invoice.periodEnd,
        subscriptionAmount: invoice.amount,
      },
    });
    await notifyOrganizationRoles(tx, invoice.organizationId, ["OWNER"], {
      type: "SUBSCRIPTION_PAID",
      title: "Subscription renewed",
      body: `Payment for ${invoice.number} was verified. Your ${invoice.plan} plan is active until ${invoice.periodEnd.toLocaleDateString("en-IN")}.`,
      href: "/dashboard/billing",
      dedupeKey: `invoice-paid:${invoice.id}`,
    });
  });
  revalidatePath("/admin/payments");
  revalidatePath("/dashboard/billing");
}
