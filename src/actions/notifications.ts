"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
export async function markNotificationRead(id: string, href: string) {
  const user = await requireUser();
  await prisma.notification.updateMany({
    where: { id, recipientId: user.id },
    data: { readAt: new Date() },
  });
  revalidatePath("/dashboard");
  revalidatePath("/admin");
  const safeHref = href.startsWith("/dashboard") || href.startsWith("/admin")
    ? href
    : "/dashboard";
  redirect(safeHref);
}
export async function markAllNotificationsRead() {
  const user = await requireUser();
  await prisma.notification.updateMany({
    where: { recipientId: user.id, readAt: null },
    data: { readAt: new Date() },
  });
  revalidatePath("/dashboard");
  revalidatePath("/admin");
}
