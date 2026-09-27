import { prisma } from "@/lib/db";
import { isAuthorizedCronRequest } from "@/lib/cron-auth";
export async function POST(request: Request) {
  if (!isAuthorizedCronRequest(request))
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  const now = new Date(),
    inTenDays = new Date(now.getTime() + 10 * 86_400_000);
  const orgs = await prisma.organization.findMany({
    where: { subscriptionEndsAt: { not: null, lte: inTenDays } },
    include: {
      memberships: {
        where: { role: "OWNER", user: { active: true } },
        select: { userId: true },
      },
    },
  });
  const superAdmins = await prisma.user.findMany({
    where: { isSuperAdmin: true, active: true },
    select: { id: true },
  });
  let created = 0;
  for (const org of orgs) {
    if (!org.subscriptionEndsAt) continue;
    const expired = org.subscriptionEndsAt < now;
    if (expired && org.subscriptionStatus === "ACTIVE")
      await prisma.organization.update({
        where: { id: org.id },
        data: { subscriptionStatus: "PAST_DUE" },
      });
    for (const owner of org.memberships) {
      const key = `subscription-${expired ? "expired" : "reminder"}:${org.id}:${org.subscriptionEndsAt.toISOString().slice(0, 10)}:${owner.userId}`;
      await prisma.notification.upsert({
        where: { dedupeKey: key },
        create: {
          recipientId: owner.userId,
          organizationId: org.id,
          type: expired ? "SUBSCRIPTION_EXPIRED" : "SUBSCRIPTION_RENEWAL",
          priority: expired ? "CRITICAL" : "IMPORTANT",
          title: expired
            ? "Subscription payment overdue"
            : "Subscription renews soon",
          body: expired
            ? `Your ${org.plan} subscription ended on ${org.subscriptionEndsAt.toLocaleDateString("en-IN")}. Please report payment to avoid suspension.`
            : `Your ${org.plan} subscription ends on ${org.subscriptionEndsAt.toLocaleDateString("en-IN")}. Review the renewal invoice.`,
          href: "/dashboard/billing",
          dedupeKey: key,
        },
        update: {},
      });
      created++;
    }
    if (expired) {
      await prisma.notification.createMany({
        data: superAdmins.map(({ id }) => ({
          recipientId: id,
          type: "CLIENT_SUBSCRIPTION_OVERDUE",
          priority: "CRITICAL" as const,
          title: "Client subscription overdue",
          body: `${org.name}'s ${org.plan} subscription ended on ${org.subscriptionEndsAt!.toLocaleDateString("en-IN")}.`,
          href: "/admin/payments",
          dedupeKey: `client-subscription-overdue:${org.id}:${org.subscriptionEndsAt!.toISOString().slice(0, 10)}:${id}`,
        })),
        skipDuplicates: true,
      });
      created += superAdmins.length;
    }
  }
  return Response.json({
    ok: true,
    organizations: orgs.length,
    notifications: created,
  });
}
