import "server-only"
import { prisma } from "@/lib/db"
import { notify } from "@/lib/notifications"
import { sendMail } from "@/lib/mailer"
import { lowStockMessage, type LowStockEvent } from "@/lib/low-stock"
import { senderAddress } from "@/lib/stock-alerts"

/**
 * Tells owners and admins that something is running low or has run out: always in the bell, and by email when the company turned that on.
 * A later crossing refreshes the same notification instead of piling up another one.
 */
export async function notifyLowStock({ organizationId, productId, variantId, event, after, lowAt }: { organizationId: string; productId: string; variantId: string; event: LowStockEvent; after: number; lowAt: number }) {
  const [variant, organization, admins, waiting] = await Promise.all([
    prisma.productVariant.findFirst({ where: { id: variantId }, select: { label: true, product: { select: { name: true } } } }),
    prisma.organization.findUnique({ where: { id: organizationId }, select: { name: true, lowStockEmail: true } }),
    prisma.membership.findMany({ where: { organizationId, role: { in: ["OWNER", "ADMIN"] }, user: { active: true } }, select: { userId: true, user: { select: { email: true } } } }),
    prisma.leadInterest.count({ where: { organizationId, productId } }),
  ])
  if (!variant || !organization) return
  const title = variant.label ? `${variant.product.name} (${variant.label})` : variant.product.name
  const message = lowStockMessage(event, title, after, lowAt, waiting)
  await Promise.all(
    admins.map(({ userId }) =>
      notify({
        recipientId: userId,
        organizationId,
        type: "low_stock",
        priority: event === "out" ? "IMPORTANT" : "NORMAL",
        title: message.title,
        body: message.body,
        href: `/dashboard/products/${productId}`,
        dedupeKey: `low-stock:${variantId}:${userId}`,
      }),
    ),
  )
  if (!organization.lowStockEmail) return
  const fromAddress = senderAddress()
  for (const admin of admins) {
    if (!admin.user.email) continue
    await sendMail({
      to: admin.user.email,
      from: fromAddress ? { name: organization.name.replace(/[\r\n"]/g, " "), address: fromAddress } : undefined,
      subject: message.title,
      html: `<p style="font-family:Arial,sans-serif;font-size:15px">${message.body.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</p><p style="font-family:Arial,sans-serif;font-size:13px;color:#666">${title.replace(/&/g, "&amp;").replace(/</g, "&lt;")}. You can turn these emails off on the Low stock page in LeadHub.</p>`,
      text: `${message.title}\n\n${message.body}\n\nYou can turn these emails off on the Low stock page in LeadHub.`,
    })
  }
}
