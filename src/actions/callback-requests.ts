"use server";

import { z } from "zod";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/admin-auth";
import { rateLimit, RATE_LIMITS } from "@/lib/rate-limit";
import type { ActionResult } from "@/actions/auth";
import type { CallbackRequestStatus } from "@prisma/client";

const requestCallbackSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  phone: z.string().trim().max(30).optional(),
  companyName: z.string().trim().max(120).optional(),
  message: z.string().trim().max(2000).optional(),
});

/**
 * The only thing the public site can do to reach the CRM now — no account
 * is created here. A super admin turns this into a real org from
 * /admin/requests once they've spoken to the person and agreed a plan.
 */
export async function requestCallback(
  _prev: unknown,
  formData: FormData,
): Promise<ActionResult> {
  const parsed = requestCallbackSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    phone: formData.get("phone") || undefined,
    companyName: formData.get("companyName") || undefined,
    message: formData.get("message") || undefined,
  });
  if (!parsed.success) {
    return { ok: false, fieldErrors: parsed.error.flatten().fieldErrors };
  }

  const hdrs = await headers();
  const ip = hdrs.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const limited = await rateLimit(
    `callback-request:${ip}`,
    RATE_LIMITS.callbackRequest.limit,
    RATE_LIMITS.callbackRequest.windowMs,
  );
  if (!limited.allowed) {
    return {
      ok: false,
      message: "Too many requests from this network. Try again later.",
    };
  }

  const request = await prisma.callbackRequest.create({ data: parsed.data });
  const admins = await prisma.user.findMany({
    where: { isSuperAdmin: true, active: true },
    select: { id: true },
  });
  await prisma.notification.createMany({
    data: admins.map((admin) => ({
      recipientId: admin.id,
      type: "CALLBACK_REQUEST",
      priority: "IMPORTANT" as const,
      title: "New callback request",
      body: `${request.name}${request.companyName ? ` from ${request.companyName}` : ""} requested a call.`,
      href: "/admin/requests",
      dedupeKey: `callback:${request.id}:${admin.id}`,
    })),
  });

  return { ok: true };
}

const setStatusSchema = z.object({
  id: z.string().min(1),
  status: z.enum(["NEW", "CONTACTED", "DECLINED"]),
});

/** CONVERTED is set only by adminCreateOrganization, never picked directly — it always carries the resulting org. */
export async function setCallbackRequestStatus(
  id: string,
  status: Extract<CallbackRequestStatus, "NEW" | "CONTACTED" | "DECLINED">,
): Promise<ActionResult> {
  await requireSuperAdmin();

  const parsed = setStatusSchema.safeParse({ id, status });
  if (!parsed.success) return { ok: false, message: "Invalid request" };

  const result = await prisma.callbackRequest.updateMany({
    where: { id: parsed.data.id },
    data: { status: parsed.data.status },
  });
  if (result.count === 0) return { ok: false, message: "Request not found" };

  revalidatePath("/admin/requests");
  return { ok: true };
}
