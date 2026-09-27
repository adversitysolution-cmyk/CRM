import type { Metadata } from "next"
import { requireOrg, requireNonTelecaller } from "@/lib/auth"
import { getTeamForOrg, getWorkspaceManagersForOrg } from "@/lib/queries/calls"
import { AddTelecallerDialog } from "@/components/settings/add-telecaller-dialog"
import { AddTeamDialog } from "@/components/settings/add-team-dialog"
import { listTeamsForOrg } from "@/lib/queries/pipelines"
import { TelecallerActiveToggle } from "@/components/settings/telecaller-active-toggle"
import { AddWorkspaceAdminDialog } from "@/components/settings/add-workspace-admin-dialog"
import { WorkspaceAdminActiveToggle } from "@/components/settings/workspace-admin-active-toggle"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { format } from "date-fns"
import { redirect } from "next/navigation"

export const metadata: Metadata = { title: "Team" }

const ROLE_LABEL: Record<string, string> = {
  TELECALLER: "Telecaller",
  MEMBER: "Member",
}

export default async function TelecallersSettingsPage({ searchParams }: { searchParams: Promise<{ role?: string; team?: string; gender?: string }> }) {
  const { organization, membership } = await requireOrg()
  requireNonTelecaller(membership)
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") {
    redirect("/dashboard")
  }

  const [team, businessTeams, workspaceManagers] = await Promise.all([
    getTeamForOrg(organization.id),
    listTeamsForOrg(organization.id),
    getWorkspaceManagersForOrg(organization.id),
  ])
  const filters = await searchParams
  const filteredTeam = team.filter((item) =>
    (!filters.role || item.role === filters.role) &&
    (!filters.gender || item.gender === filters.gender) &&
    (!filters.team || item.teamMemberships.some((membership) => membership.team.id === filters.team))
  )

  return (
    <div className="max-w-5xl space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E7E5E0] pb-5">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-neutral-900">My Team</h1>
          <p className="mt-1 text-xs sm:text-sm text-neutral-600">
            Telecallers receive leads manually. Business-team members receive them automatically as leads move through pipeline stages.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {membership.role === "OWNER" && <AddWorkspaceAdminDialog />}
          <AddTeamDialog />
          <AddTelecallerDialog teams={businessTeams} />
        </div>
      </div>

      <section className="rounded-2xl border border-[#E2DFD8] bg-white p-5 shadow-2xs">
        <div className="mb-4">
          <h2 className="text-sm font-bold text-neutral-900">Workspace management</h2>
          <p className="mt-1 text-xs text-neutral-500">
            The owner controls administrator access. Administrators can run daily CRM operations across the workspace.
          </p>
        </div>
        <div className="overflow-hidden rounded-xl border border-[#ECE9E2]">
          <Table>
            <TableHeader>
              <TableRow className="bg-[#FAF8F5] hover:bg-[#FAF8F5]">
                <TableHead className="text-xs font-semibold text-neutral-700">Name</TableHead>
                <TableHead className="text-xs font-semibold text-neutral-700">Role</TableHead>
                <TableHead className="text-xs font-semibold text-neutral-700">Title</TableHead>
                <TableHead className="text-xs font-semibold text-neutral-700">Email</TableHead>
                <TableHead className="text-xs font-semibold text-neutral-700">Added</TableHead>
                <TableHead className="text-xs font-semibold text-neutral-700">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {workspaceManagers.map((manager) => (
                <TableRow key={manager.id} className="border-b border-[#F0EDE6] hover:bg-[#FAF8F5]">
                  <TableCell className="text-xs font-semibold text-neutral-900">{manager.user.name}</TableCell>
                  <TableCell>
                    <span className="rounded-md border border-[#E2DFD8] bg-[#F4F1EB] px-2 py-0.5 text-[10px] font-semibold text-neutral-700">
                      {manager.role === "OWNER" ? "Workspace Owner" : "Administrator"}
                    </span>
                  </TableCell>
                  <TableCell className="text-[11px] text-neutral-600">{manager.title ?? "—"}</TableCell>
                  <TableCell className="text-[11px] font-mono text-neutral-600">{manager.user.email}</TableCell>
                  <TableCell className="text-[11px] text-neutral-500">{format(manager.createdAt, "MMM d, yyyy")}</TableCell>
                  <TableCell>
                    {manager.role === "ADMIN" && membership.role === "OWNER" ? (
                      <WorkspaceAdminActiveToggle userId={manager.userId} active={manager.user.active} />
                    ) : (
                      <span className={`text-[11px] font-semibold ${manager.user.active ? "text-emerald-700" : "text-neutral-400"}`}>
                        {manager.user.active ? "Active" : "Disabled"}
                      </span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </section>

      <form method="get" className="flex flex-wrap items-end gap-3 rounded-2xl border border-[#E2DFD8] bg-white p-4 shadow-2xs">
        <label className="space-y-1 text-xs font-semibold text-neutral-600">Role<select name="role" defaultValue={filters.role ?? ""} className="block h-9 rounded-lg border border-[#D8D5CD] bg-white px-3 font-normal text-neutral-900"><option value="">All roles</option><option value="TELECALLER">Telecaller</option><option value="MEMBER">Member</option></select></label>
        <label className="space-y-1 text-xs font-semibold text-neutral-600">Business team<select name="team" defaultValue={filters.team ?? ""} className="block h-9 rounded-lg border border-[#D8D5CD] bg-white px-3 font-normal text-neutral-900"><option value="">All teams</option>{businessTeams.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label className="space-y-1 text-xs font-semibold text-neutral-600">Gender<select name="gender" defaultValue={filters.gender ?? ""} className="block h-9 rounded-lg border border-[#D8D5CD] bg-white px-3 font-normal text-neutral-900"><option value="">All genders</option><option value="MALE">Male</option><option value="FEMALE">Female</option><option value="OTHER">Other</option><option value="PREFER_NOT_TO_SAY">Prefer not to say</option></select></label>
        <button type="submit" className="h-9 rounded-lg bg-neutral-900 px-4 text-xs font-semibold text-white">Apply filters</button>
        {(filters.role || filters.team || filters.gender) && <a href="/dashboard/settings/telecallers" className="h-9 px-2 py-2 text-xs font-semibold text-neutral-500">Reset</a>}
      </form>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <details open className="rounded-2xl border border-[#E2DFD8] bg-white p-4 shadow-2xs">
          <summary className="cursor-pointer text-sm font-bold text-neutral-900">Telecallers <span className="ml-1 text-xs font-medium text-neutral-400">{team.filter((item) => item.role === "TELECALLER").length}</span></summary>
          <div className="mt-3 space-y-2">{team.filter((item) => item.role === "TELECALLER").map((item) => <div key={item.id} className="rounded-xl bg-[#FAF8F5] px-3 py-2 text-xs"><p className="font-semibold text-neutral-900">{item.user.name}</p><p className="text-neutral-500">{item.gender ? item.gender.replaceAll("_", " ").toLowerCase() : "Gender not specified"}</p></div>)}</div>
        </details>
        {businessTeams.map((businessTeam) => {
          const members = team.filter((item) => item.teamMemberships.some((membership) => membership.team.id === businessTeam.id))
          return <details key={businessTeam.id} className="rounded-2xl border border-[#E2DFD8] bg-white p-4 shadow-2xs">
            <summary className="cursor-pointer text-sm font-bold text-neutral-900">{businessTeam.name} <span className="ml-1 text-xs font-medium text-neutral-400">{members.length}</span></summary>
            <div className="mt-3 space-y-2">{members.map((item) => <div key={item.id} className="rounded-xl bg-[#FAF8F5] px-3 py-2 text-xs"><p className="font-semibold text-neutral-900">{item.user.name}</p><p className="text-neutral-500">{item.title ?? "Member"} · {item.gender ? item.gender.replaceAll("_", " ").toLowerCase() : "gender not specified"}</p></div>)}{members.length === 0 && <p className="text-xs text-neutral-500">No members yet.</p>}</div>
          </details>
        })}
      </div>

      <div className="rounded-2xl border border-[#E2DFD8] bg-white shadow-2xs overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="border-b border-[#ECE9E2] bg-[#FAF8F5] hover:bg-transparent">
              <TableHead className="text-xs font-semibold text-neutral-700">Name</TableHead>
              <TableHead className="text-xs font-semibold text-neutral-700">Role</TableHead>
              <TableHead className="text-xs font-semibold text-neutral-700">Title</TableHead>
              <TableHead className="text-xs font-semibold text-neutral-700">Business team</TableHead>
              <TableHead className="text-xs font-semibold text-neutral-700">Gender</TableHead>
              <TableHead className="text-xs font-semibold text-neutral-700">Email</TableHead>
              <TableHead className="text-xs font-semibold text-neutral-700">Added</TableHead>
              <TableHead className="text-xs font-semibold text-neutral-700">Active</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredTeam.map((t) => (
              <TableRow key={t.userId} className="border-b border-[#F0EDE6] hover:bg-[#FAF8F5]">
                <TableCell className="text-xs font-semibold text-neutral-900">{t.user.name}</TableCell>
                <TableCell>
                  <span className="rounded-md border border-[#E2DFD8] bg-[#F4F1EB] px-2 py-0.5 text-[10px] font-semibold text-neutral-700">
                    {ROLE_LABEL[t.role] ?? t.role}
                  </span>
                </TableCell>
                <TableCell className="text-[11px] text-neutral-600">{t.title ?? "—"}</TableCell>
                <TableCell className="text-[11px] text-neutral-600">{t.teamMemberships.map((item) => item.team.name).join(", ") || "—"}</TableCell>
                <TableCell className="text-[11px] text-neutral-600">{t.gender ? t.gender.replaceAll("_", " ").toLowerCase() : "—"}</TableCell>
                <TableCell className="text-[11px] font-mono text-neutral-600">{t.user.email}</TableCell>
                <TableCell className="text-[11px] text-neutral-500">{format(t.createdAt, "MMM d, yyyy")}</TableCell>
                <TableCell>
                  <TelecallerActiveToggle userId={t.userId} active={t.user.active} />
                </TableCell>
              </TableRow>
            ))}
            {filteredTeam.length === 0 && (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={8} className="text-center text-xs text-neutral-500 py-8">
                  No team members match these filters.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
