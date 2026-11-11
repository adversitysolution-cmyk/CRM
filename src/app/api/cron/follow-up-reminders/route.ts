import { prisma } from "@/lib/db";
import { sendMail } from "@/lib/mailer";
import { isAuthorizedCronRequest } from "@/lib/cron-auth";

export const dynamic = "force-dynamic";

/**
 * Meant to run once a day (e.g. 9am) via an external scheduler. Emails each
 * active telecaller the leads whose follow-up is due today or overdue.
 * Idempotent to call more than once — it doesn't mutate anything, just
 * re-sends the current due list.
 */
export async function POST(request: Request) {
  if (!isAuthorizedCronRequest(request)) {
    return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  const telecallers = await prisma.membership.findMany({
    where: { role: { in: ["TELECALLER", "MEMBER"] }, user: { active: true } },
    include: { user: { select: { id: true, email: true, name: true } } },
  });

  const now = new Date();
  const appUrl = process.env.APP_URL ?? "";
  let telecallersNotified = 0;

  for (const tc of telecallers) {
    const dueLeads = await prisma.lead.findMany({
      where: {
        organizationId: tc.organizationId,
        assignedToId: tc.userId,
        nextFollowUpAt: { lte: now },
      },
      select: { id: true, name: true, nextFollowUpAt: true },
      orderBy: { nextFollowUpAt: "asc" },
      take: 50,
    });
    if (dueLeads.length === 0) continue;

    const dayKey = now.toISOString().slice(0, 10);
    await prisma.notification.upsert({
      where: { dedupeKey: `followups:${tc.userId}:${dayKey}` },
      create: {
        recipientId: tc.userId,
        organizationId: tc.organizationId,
        type: "FOLLOW_UP_DUE",
        priority: "IMPORTANT",
        title: `${dueLeads.length} follow-up${dueLeads.length === 1 ? "" : "s"} due`,
        body: `${dueLeads[0]?.name ?? "A lead"}${dueLeads.length > 1 ? ` and ${dueLeads.length - 1} more need attention.` : " needs attention."}`,
        href: "/dashboard/calls",
        dedupeKey: `followups:${tc.userId}:${dayKey}`,
      },
      update: { readAt: null, createdAt: now },
    });

    const plural = dueLeads.length === 1 ? "" : "s";
    const subject = `${dueLeads.length} follow-up${plural} due today`;
    const text = `Hi ${tc.user.name},\n\nYou have ${dueLeads.length} follow-up${plural} due:\n\n${dueLeads
      .map(
        (l) =>
          `- ${l.name ?? "Unnamed lead"} — ${appUrl}/dashboard/calls/${l.id}`,
      )
      .join("\n")}\n\nOpen your queue: ${appUrl}/dashboard/calls`;
    const html = `
      <p>Hi ${tc.user.name},</p>
      <p>You have <strong>${dueLeads.length}</strong> follow-up${plural} due:</p>
      <ul>${dueLeads.map((l) => `<li><a href="${appUrl}/dashboard/calls/${l.id}">${l.name ?? "Unnamed lead"}</a></li>`).join("")}</ul>
      <p><a href="${appUrl}/dashboard/calls">Open your call queue</a></p>
    `;

    await sendMail({ to: tc.user.email, subject, text, html });
    telecallersNotified++;
  }

  return Response.json({
    ok: true,
    telecallersChecked: telecallers.length,
    telecallersNotified,
  });
}
