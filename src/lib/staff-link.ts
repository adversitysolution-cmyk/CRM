import "server-only"
import { prisma } from "@/lib/db"
import { makeStaffCode, normalizeStaffRef } from "@/lib/staff-code"

const WORKERS = ["TELECALLER", "MEMBER"] as const

/** Gives every active telecaller and team member a staff code if they have none. Safe to run many times. */
export async function ensureStaffCodes(organizationId: string): Promise<void> {
  const rows = await prisma.membership.findMany({ where: { organizationId, role: { in: [...WORKERS] } }, select: { id: true, staffCode: true, user: { select: { name: true } } }, orderBy: { createdAt: "asc" } })
  const taken = new Set(rows.flatMap((row) => (row.staffCode ? [row.staffCode] : [])))
  for (const row of rows) {
    if (row.staffCode) continue
    const code = makeStaffCode(row.user.name, taken)
    taken.add(code)
    await prisma.membership.update({ where: { id: row.id }, data: { staffCode: code } }).catch(() => taken.delete(code))
  }
}

export type StaffMatch = { userId: string; name: string; available: boolean }

/** Who a link or a typed Staff ID belongs to. Only an active telecaller or team member of this company counts. */
export async function findStaffByRef(organizationId: string, ref: unknown): Promise<StaffMatch | null> {
  const code = normalizeStaffRef(ref)
  if (!code) return null
  const row = await prisma.membership.findFirst({ where: { organizationId, staffCode: code, role: { in: [...WORKERS] }, user: { active: true } }, select: { userId: true, availableForLeads: true, user: { select: { name: true } } } })
  return row ? { userId: row.userId, name: row.user.name ?? "A team member", available: row.availableForLeads } : null
}
