import "server-only";
import type { Prisma, NotificationPriority } from "@prisma/client";
import { prisma } from "@/lib/db";

export async function notify(input: {
  recipientId: string;
  organizationId?: string | null;
  type: string;
  priority?: NotificationPriority;
  title: string;
  body: string;
  href?: string;
  dedupeKey?: string;
}) {
  const data = { ...input, priority: input.priority ?? ("NORMAL" as const) };
  if (input.dedupeKey)
    return prisma.notification.upsert({
      where: { dedupeKey: input.dedupeKey },
      create: data,
      update: {
        title: input.title,
        body: input.body,
        href: input.href,
        priority: data.priority,
        readAt: null,
        createdAt: new Date(),
      },
    });
  return prisma.notification.create({ data });
}

export async function notifyOrganizationRoles(
  tx: Prisma.TransactionClient,
  organizationId: string,
  roles: ("OWNER" | "ADMIN" | "MEMBER" | "TELECALLER")[],
  notification: Omit<
    Parameters<typeof notify>[0],
    "recipientId" | "organizationId"
  >,
) {
  const recipients = await tx.membership.findMany({
    where: { organizationId, role: { in: roles }, user: { active: true } },
    select: { userId: true },
  });
  await Promise.all(
    recipients.map(({ userId }) =>
      tx.notification.create({
        data: {
          recipientId: userId,
          organizationId,
          type: notification.type,
          priority: notification.priority ?? "NORMAL",
          title: notification.title,
          body: notification.body,
          href: notification.href,
          dedupeKey: notification.dedupeKey
            ? `${notification.dedupeKey}:${userId}`
            : undefined,
        },
      }),
    ),
  );
}

export async function getNotifications(recipientId: string) {
  const [items, unread] = await Promise.all([
    prisma.notification.findMany({
      where: { recipientId },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
    prisma.notification.count({ where: { recipientId, readAt: null } }),
  ]);
  return { items, unread };
}
