"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { verifyPassword, dummyVerify, hashPassword } from "@/lib/password";
import { createSession, destroySession } from "@/lib/session";
import { requireSuperAdmin } from "@/lib/admin-auth";
import { rateLimit, RATE_LIMITS } from "@/lib/rate-limit";
import { sendAccountDeletedEmail, sendClientWelcomeEmail } from "@/lib/mailer";
import { randomToken } from "@/lib/crypto";
import { COMPANY_TYPES } from "@/lib/company-types";
import { env } from "@/lib/env";
import { ensureDefaultPipeline } from "@/lib/pipeline";
import type { ActionResult } from "@/actions/auth";

const adminLogInSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
});

export async function adminLogIn(
  _prev: unknown,
  formData: FormData,
): Promise<ActionResult> {
  const parsed = adminLogInSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return { ok: false, message: "Invalid email or password" };
  }

  const { email, password } = parsed.data;
  const hdrs = await headers();
  const ip = hdrs.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const userAgent = hdrs.get("user-agent");

  const limited = rateLimit(
    `admin-login:${ip}:${email}`,
    RATE_LIMITS.login.limit,
    RATE_LIMITS.login.windowMs,
  );
  if (!limited.allowed) {
    return { ok: false, message: "Too many attempts. Try again later." };
  }

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !user.isSuperAdmin || !user.active) {
    await dummyVerify();
    if (user) {
      await prisma.loginEvent.create({
        data: { userId: user.id, email, success: false, ip, userAgent },
      });
    }
    return { ok: false, message: "Invalid email or password" };
  }

  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) {
    await prisma.loginEvent.create({
      data: { userId: user.id, email, success: false, ip, userAgent },
    });
    return { ok: false, message: "Invalid email or password" };
  }

  await prisma.loginEvent.create({
    data: { userId: user.id, email, success: true, ip, userAgent },
  });
  await createSession(user.id);
  redirect("/admin");
}

export async function adminLogOut() {
  await destroySession();
  redirect("/admin/login");
}

const deleteSchema = z.object({
  organizationId: z.string().min(1),
  confirmName: z.string().min(1),
});

export async function adminDeleteOrganization(
  _prev: unknown,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requireSuperAdmin();

  const parsed = deleteSchema.safeParse({
    organizationId: formData.get("organizationId"),
    confirmName: formData.get("confirmName"),
  });
  if (!parsed.success) {
    return { ok: false, message: "Invalid request" };
  }

  const { organizationId, confirmName } = parsed.data;

  const org = await prisma.organization.findUnique({
    where: { id: organizationId },
    include: {
      memberships: {
        where: { role: "OWNER" },
        take: 1,
        include: { user: { select: { email: true } } },
      },
    },
  });

  if (!org) {
    return { ok: false, message: "Client not found" };
  }

  if (confirmName.trim() !== org.name) {
    return {
      ok: false,
      message: "Client name did not match. Nothing was deleted.",
    };
  }

  const ownerEmail = org.memberships[0]?.user.email ?? null;

  if (ownerEmail) {
    await sendAccountDeletedEmail(ownerEmail, org.name);
  }

  await prisma.$transaction([
    prisma.adminAuditLog.create({
      data: {
        adminUserId: admin.id,
        action: "ORG_DELETED",
        targetOrgId: org.id,
        targetOrgName: org.name,
        targetOrgEmail: ownerEmail,
      },
    }),
    prisma.organization.delete({ where: { id: organizationId } }),
  ]);

  revalidatePath("/admin/clients");
  revalidatePath("/admin");
  redirect("/admin/clients");
}

const createClientSchema = z.object({
  organizationName: z
    .string()
    .trim()
    .min(2, "Company name must be at least 2 characters")
    .max(80),
  companyType: z.enum(COMPANY_TYPES),
  timezone: z.string().trim().min(1),
  ownerName: z.string().trim().min(1, "Owner name is required").max(120),
  ownerEmail: z.string().trim().toLowerCase().email("Enter a valid email"),
  plan: z.enum(["BASIC", "PRO", "ENTERPRISE"]),
  subscriptionAmount: z.coerce.number().positive(),
  subscriptionDays: z.coerce.number().int().min(1).max(730),
  requestId: z.string().trim().min(1).optional(),
});

/**
 * Onboards a new paying client: creates their Organization + owner User in
 * one transaction, emails the owner a temporary password (they're forced to
 * change it on first login via User.mustChangePassword), and logs the action
 * for the platform audit trail. This is the only way an org ever gets
 * created — there is no self-signup any more, only the "Request a callback"
 * form (CallbackRequest) which a super admin turns into a real client here.
 * When requestId is set (came from /admin/requests's "Create client from
 * this"), that request is marked CONVERTED and linked to the new org in the
 * same transaction.
 */
export async function adminCreateOrganization(
  _prev: unknown,
  formData: FormData,
): Promise<ActionResult<{ organizationId: string; emailWarning?: string }>> {
  const admin = await requireSuperAdmin();

  const parsed = createClientSchema.safeParse({
    organizationName: formData.get("organizationName"),
    companyType: formData.get("companyType"),
    timezone: formData.get("timezone"),
    ownerName: formData.get("ownerName"),
    ownerEmail: formData.get("ownerEmail"),
    plan: formData.get("plan"),
    subscriptionAmount: formData.get("subscriptionAmount"),
    subscriptionDays: formData.get("subscriptionDays"),
    requestId: formData.get("requestId") || undefined,
  });
  if (!parsed.success) {
    return { ok: false, fieldErrors: parsed.error.flatten().fieldErrors };
  }

  const {
    organizationName,
    companyType,
    timezone,
    ownerName,
    ownerEmail,
    plan,
    subscriptionAmount,
    subscriptionDays,
    requestId,
  } = parsed.data;

  const existing = await prisma.user.findUnique({
    where: { email: ownerEmail },
  });
  if (existing) {
    return {
      ok: false,
      fieldErrors: {
        ownerEmail: ["An account with this email already exists"],
      },
    };
  }

  const tempPassword = randomToken(12);
  const passwordHash = await hashPassword(tempPassword);

  const { organization } = await prisma.$transaction(async (tx) => {
    const subscriptionStartedAt = new Date();
    const subscriptionEndsAt = new Date(
      subscriptionStartedAt.getTime() + subscriptionDays * 86_400_000,
    );
    const organization = await tx.organization.create({
      data: {
        name: organizationName,
        companyType,
        timezone,
        plan,
        subscriptionAmount,
        subscriptionStartedAt,
        subscriptionEndsAt,
      },
    });
    const user = await tx.user.create({
      data: {
        name: ownerName,
        email: ownerEmail,
        passwordHash,
        mustChangePassword: true,
      },
    });
    await tx.membership.create({
      data: { userId: user.id, organizationId: organization.id, role: "OWNER" },
    });
    await ensureDefaultPipeline(tx, organization.id);
    const invoiceCount = await tx.subscriptionInvoice.count();
    await tx.subscriptionInvoice.create({
      data: {
        organizationId: organization.id,
        number: `LH-${String(invoiceCount + 1).padStart(6, "0")}`,
        plan,
        amount: subscriptionAmount,
        status: "PAID",
        dueAt: subscriptionStartedAt,
        periodStart: subscriptionStartedAt,
        periodEnd: subscriptionEndsAt,
        paidAt: subscriptionStartedAt,
        recordedById: admin.id,
      },
    });
    if (requestId) {
      await tx.callbackRequest.updateMany({
        where: { id: requestId },
        data: { status: "CONVERTED", convertedOrgId: organization.id },
      });
    }
    await tx.adminAuditLog.create({
      data: {
        adminUserId: admin.id,
        action: "ORG_CREATED",
        targetOrgId: organization.id,
        targetOrgName: organization.name,
        targetOrgEmail: ownerEmail,
        metadata: { plan },
      },
    });
    return { organization };
  }, { timeout: 30000 });

  const emailResult = await sendClientWelcomeEmail({
    to: ownerEmail,
    ownerName,
    orgName: organizationName,
    tempPassword,
    loginUrl: `${env.APP_URL}/login`,
  });

  revalidatePath("/admin/clients");
  revalidatePath("/admin");
  if (requestId) revalidatePath("/admin/requests");

  if (!emailResult.ok) {
    // Org is created either way — surface the credentials so the admin can hand them over manually.
    return {
      ok: true,
      data: {
        organizationId: organization.id,
        emailWarning: `Welcome email didn't send (${emailResult.reason}). Temporary password: ${tempPassword}`,
      },
    };
  }

  return { ok: true, data: { organizationId: organization.id } };
}

const subscriptionStatusSchema = z.object({
  organizationId: z.string().min(1),
  status: z.enum(["ACTIVE", "SUSPENDED"]),
});

/**
 * Manual pay-or-suspend switch: flips an org's subscriptionStatus. requireOrg()
 * checks this on every dashboard request, so a suspended org's members see a
 * paused notice immediately, with no data deleted and nothing else disturbed.
 */
export async function adminSetSubscriptionStatus(
  _prev: unknown,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requireSuperAdmin();

  const parsed = subscriptionStatusSchema.safeParse({
    organizationId: formData.get("organizationId"),
    status: formData.get("status"),
  });
  if (!parsed.success) {
    return { ok: false, message: "Invalid request" };
  }

  const { organizationId, status } = parsed.data;
  const org = await prisma.organization.findUnique({
    where: { id: organizationId },
  });
  if (!org) return { ok: false, message: "Client not found" };

  await prisma.$transaction([
    prisma.organization.update({
      where: { id: organizationId },
      data: { subscriptionStatus: status },
    }),
    prisma.adminAuditLog.create({
      data: {
        adminUserId: admin.id,
        action: status === "SUSPENDED" ? "ORG_SUSPENDED" : "ORG_RESTORED",
        targetOrgId: org.id,
        targetOrgName: org.name,
      },
    }),
  ]);

  revalidatePath(`/admin/clients/${organizationId}`);
  revalidatePath("/admin/clients");
  return { ok: true };
}

const setPlanSchema = z.object({
  organizationId: z.string().min(1),
  plan: z.enum(["BASIC", "PRO", "ENTERPRISE"]),
});

/**
 * Changes an org's plan. Nothing else needs to happen here — stageAllows()
 * (src/lib/stage.ts) reads Organization.plan live on every feature check, so
 * a downgrade takes effect on the org's very next request, including for a
 * PipelineStage flag the org had already switched on under the old plan.
 */
export async function adminSetPlan(
  _prev: unknown,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requireSuperAdmin();

  const parsed = setPlanSchema.safeParse({
    organizationId: formData.get("organizationId"),
    plan: formData.get("plan"),
  });
  if (!parsed.success) return { ok: false, message: "Invalid request" };

  const { organizationId, plan } = parsed.data;
  const org = await prisma.organization.findUnique({
    where: { id: organizationId },
  });
  if (!org) return { ok: false, message: "Client not found" };
  if (org.plan === plan) return { ok: true };

  await prisma.$transaction([
    prisma.organization.update({
      where: { id: organizationId },
      data: { plan },
    }),
    prisma.adminAuditLog.create({
      data: {
        adminUserId: admin.id,
        action: "ORG_PLAN_CHANGED",
        targetOrgId: org.id,
        targetOrgName: org.name,
        metadata: { from: org.plan, to: plan },
      },
    }),
  ]);

  revalidatePath(`/admin/clients/${organizationId}`);
  revalidatePath("/admin/clients");
  return { ok: true };
}
