import type { Metadata } from "next"
import { requireOrg, requireNonTelecaller } from "@/lib/auth"
import { getTeamForOrg } from "@/lib/queries/calls"
import { AddTelecallerDialog } from "@/components/settings/add-telecaller-dialog"
import { TelecallerActiveToggle } from "@/components/settings/telecaller-active-toggle"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { format } from "date-fns"
import { redirect } from "next/navigation"

export const metadata: Metadata = { title: "Team" }

const ROLE_LABEL: Record<string, string> = {
  TELECALLER: "Telecaller",
  MEMBER: "Member",
}

export default async function TelecallersSettingsPage() {
  const { organization, membership } = await requireOrg()
  requireNonTelecaller(membership)
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") {
    redirect("/dashboard")
  }

  const team = await getTeamForOrg(organization.id)

  return (
    <div className="max-w-5xl space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E7E5E0] pb-5">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-neutral-900">Team</h1>
          <p className="mt-1 text-xs sm:text-sm text-neutral-600">
            Telecallers and Members — the people leads actually get assigned to, by hand from the Leads
            page or automatically via a pipeline stage&apos;s default owner. Nothing is auto-assigned to a
            new team member just for existing.
          </p>
        </div>
        <AddTelecallerDialog />
      </div>

      <div className="rounded-2xl border border-[#E2DFD8] bg-white shadow-2xs overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="border-b border-[#ECE9E2] bg-[#FAF8F5] hover:bg-transparent">
              <TableHead className="text-xs font-semibold text-neutral-700">Name</TableHead>
              <TableHead className="text-xs font-semibold text-neutral-700">Role</TableHead>
              <TableHead className="text-xs font-semibold text-neutral-700">Title</TableHead>
              <TableHead className="text-xs font-semibold text-neutral-700">Email</TableHead>
              <TableHead className="text-xs font-semibold text-neutral-700">Added</TableHead>
              <TableHead className="text-xs font-semibold text-neutral-700">Active</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {team.map((t) => (
              <TableRow key={t.userId} className="border-b border-[#F0EDE6] hover:bg-[#FAF8F5]">
                <TableCell className="text-xs font-semibold text-neutral-900">{t.user.name}</TableCell>
                <TableCell>
                  <span className="rounded-md border border-[#E2DFD8] bg-[#F4F1EB] px-2 py-0.5 text-[10px] font-semibold text-neutral-700">
                    {ROLE_LABEL[t.role] ?? t.role}
                  </span>
                </TableCell>
                <TableCell className="text-[11px] text-neutral-600">{t.title ?? "—"}</TableCell>
                <TableCell className="text-[11px] font-mono text-neutral-600">{t.user.email}</TableCell>
                <TableCell className="text-[11px] text-neutral-500">{format(t.createdAt, "MMM d, yyyy")}</TableCell>
                <TableCell>
                  <TelecallerActiveToggle userId={t.userId} active={t.user.active} />
                </TableCell>
              </TableRow>
            ))}
            {team.length === 0 && (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={6} className="text-center text-xs text-neutral-500 py-8">
                  No team members yet. Add a telecaller or a member to start assigning leads.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
