"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireOrg } from "@/lib/auth";
import type { ActionResult } from "@/actions/auth";
import { meetingTypeInputSchema } from "@/lib/meeting-type-definition";
import { getJitsiConfig } from "@/lib/jitsi";

function slugify(name: string) {
  return (
    name
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 55) || "meeting"
  );
}

export async function saveMeetingType(
  id: string | null,
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const { organization, membership, user } = await requireOrg();
  if (
    !membership.canHostMeetings ||
    !user.active
  )
    return {
      ok: false,
      message: "Meeting hosting is not enabled for your account",
    };
  const parsed = meetingTypeInputSchema.safeParse(input);
  if (!parsed.success)
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Check meeting details",
    };
  const data = { ...parsed.data, questions: parsed.data.questions };
  if (id) {
    const existing = await prisma.meetingType.findFirst({
      where: { id, organizationId: organization.id, hostId: user.id },
      select: { isActive: true },
    });
    if (!existing) return { ok: false, message: "Meeting type not found" };
    if (existing.isActive && data.locationType === "VIDEO" && !getJitsiConfig())
      return {
        ok: false,
        message: "Configure Jitsi before enabling built-in video",
      };
    const result = await prisma.meetingType.updateMany({
      where: { id, organizationId: organization.id, hostId: user.id },
      data,
    });
    if (!result.count) return { ok: false, message: "Meeting type not found" };
    revalidatePath(`/dashboard/conversations/meetings/${id}`);
    revalidatePath("/dashboard/conversations/meetings");
    return { ok: true, data: { id } };
  }
  const slug = `${slugify(parsed.data.name)}-${randomBytes(4).toString("hex")}`;
  const created = await prisma.meetingType.create({
    data: { ...data, slug, organizationId: organization.id, hostId: user.id },
    select: { id: true },
  });
  revalidatePath("/dashboard/conversations/meetings");
  return { ok: true, data: { id: created.id } };
}

export async function setMeetingTypePublished(
  id: string,
  publish: boolean,
): Promise<ActionResult> {
  const { organization, membership, user } = await requireOrg();
  if (
    !membership.canHostMeetings ||
    !user.active
  )
    return {
      ok: false,
      message: "Meeting hosting is not enabled for your account",
    };
  const type = await prisma.meetingType.findFirst({
    where: { id, organizationId: organization.id, hostId: user.id },
  });
  if (!type) return { ok: false, message: "Meeting type not found" };
  if (publish) {
    if (type.locationType === "VIDEO" && !getJitsiConfig())
      return {
        ok: false,
        message:
          "Set JITSI_PUBLIC_URL, JITSI_JWT_APP_ID, and JITSI_JWT_SECRET on the server before publishing a video meeting.",
      };
    const [weeklyWindows, host] = await Promise.all([
      prisma.meetingAvailability.count({
        where: { organizationId: organization.id, membershipId: membership.id },
      }),
      prisma.membership.findFirst({
        where: {
          id: membership.id,
          organizationId: organization.id,
          canHostMeetings: true,
          user: { active: true },
        },
      }),
    ]);
    if (!host || !weeklyWindows)
      return { ok: false, message: "Set your availability before publishing" };
  }
  await prisma.meetingType.update({
    where: { id: type.id },
    data: { isActive: publish },
  });
  revalidatePath(`/dashboard/conversations/meetings/${id}`);
  revalidatePath("/dashboard/conversations/meetings");
  revalidatePath(`/book/${organization.id}/${type.slug}`);
  return { ok: true };
}
