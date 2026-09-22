import { prisma } from "@/lib/db"
import { sendMail } from "@/lib/mailer"
import { isAuthorizedCronRequest } from "@/lib/cron-auth"

export const dynamic = "force-dynamic"

const DAY_MS = 24 * 60 * 60 * 1000

/**
 * Meant to run weekly via an external scheduler. Emails each org's
 * owners/admins a per-telecaller summary (calls made, converted this week)
 * and flags anyone with no logged calls in 2+ days.
 */
export async function POST(request: Request) {
  if (!isAuthorizedCronRequest(request)) {
    return Response.json({ ok: false, error: "unauthorized" }, { status: 401 })
  }

  const now = new Date()
  const weekAgo = new Date(now.getTime() - 7 * DAY_MS)
  const staleThreshold = new Date(now.getTime() - 2 * DAY_MS)

  const orgs = await prisma.organization.findMany({ select: { id: true, name: true } })
  let emailsSent = 0

  for (const org of orgs) {
    const telecallers = await prisma.membership.findMany({
      where: { organizationId: org.id, role: "TELECALLER" },
      include: { user: { select: { id: true, name: true } } },
    })
    if (telecallers.length === 0) continue

    const [callCounts, convertedCounts, lastCallRows, admins] = await Promise.all([
      prisma.callLog.groupBy({
        by: ["calledById"],
        where: { organizationId: org.id, createdAt: { gte: weekAgo } },
        _count: { _all: true },
      }),
      prisma.lead.groupBy({
        by: ["assignedToId"],
        where: { organizationId: org.id, convertedAt: { gte: weekAgo } },
        _count: { _all: true },
      }),
      prisma.callLog.groupBy({
        by: ["calledById"],
        where: { organizationId: org.id },
        _max: { createdAt: true },
      }),
      prisma.membership.findMany({
        where: { organizationId: org.id, role: { in: ["OWNER", "ADMIN"] } },
        include: { user: { select: { email: true, name: true } } },
      }),
    ])
    if (admins.length === 0) continue

    const callMap = new Map(callCounts.map((r) => [r.calledById, r._count._all]))
    const convMap = new Map(convertedCounts.map((r) => [r.assignedToId, r._count._all]))
    const lastCallMap = new Map(lastCallRows.map((r) => [r.calledById, r._max.createdAt]))

    const rows = telecallers.map((tc) => {
      const calls = callMap.get(tc.userId) ?? 0
      const converted = convMap.get(tc.userId) ?? 0
      const lastCall = lastCallMap.get(tc.userId) ?? null
      const stale = !lastCall || lastCall < staleThreshold
      return { name: tc.user.name, calls, converted, stale }
    })

    const text = `Weekly telecaller summary — ${org.name}\n\n${rows
      .map((r) => `${r.name}: ${r.calls} calls, ${r.converted} converted${r.stale ? " — NO CALLS IN 2+ DAYS" : ""}`)
      .join("\n")}`
    const html = `
      <p>Weekly telecaller summary for <strong>${org.name}</strong>:</p>
      <ul>${rows
        .map(
          (r) =>
            `<li>${r.name}: ${r.calls} calls, ${r.converted} converted${
              r.stale ? ` <strong style="color:#b91c1c">— no calls in 2+ days</strong>` : ""
            }</li>`
        )
        .join("")}</ul>
    `

    for (const admin of admins) {
      await sendMail({ to: admin.user.email, subject: `Weekly telecaller summary — ${org.name}`, text, html })
      emailsSent++
    }
  }

  return Response.json({ ok: true, orgsChecked: orgs.length, emailsSent })
}
