import { notFound } from "next/navigation"
import type { Metadata } from "next"
import { Users, Radio, KeyRound, Activity, LogIn } from "lucide-react"
import { getOrganizationForAdmin } from "@/lib/queries/admin"
import { AdminStatCard } from "@/components/admin/admin-stat-card"
import { AdminApiCallsChart } from "@/components/admin/admin-api-calls-chart"
import { DeleteClientDialog } from "@/components/admin/delete-client-dialog"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { format, formatDistanceToNow } from "date-fns"

export const metadata: Metadata = { title: "Client Detail — LeadHub Admin" }

export default async function AdminClientDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const org = await getOrganizationForAdmin(id)
  if (!org) notFound()

  const owner = org.members.find((m) => m.role === "OWNER") ?? org.members[0] ?? null

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-white">{org.name}</h1>
          <p className="text-xs sm:text-sm text-neutral-400 mt-1">
            {org.companyType} • Created {format(org.createdAt, "MMM d, yyyy")} • {org.timezone}
          </p>
        </div>
        <DeleteClientDialog
          organizationId={org.id}
          organizationName={org.name}
          ownerEmail={owner?.email ?? null}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <AdminStatCard label="Total leads" value={org.leadCount} icon={Users} />
        <AdminStatCard label="Sources" value={org.sourceCount} icon={Radio} />
        <AdminStatCard label="API keys" value={org.apiKeyCount} icon={KeyRound} />
        <AdminStatCard label="API calls (30d)" value={org.apiCallsLast30} icon={Activity} hint={`${org.apiCallCountAllTime} all-time`} />
      </div>

      <div className="rounded-2xl border border-neutral-800 bg-neutral-900 p-6 shadow-2xs">
        <div className="mb-4">
          <h3 className="text-base font-bold text-white">API Calls Per Day</h3>
          <p className="text-xs text-neutral-500">Trailing 14-day request volume for this client</p>
        </div>
        <AdminApiCallsChart data={org.requestsPerDay} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-neutral-800 bg-neutral-900 p-6 shadow-2xs">
          <h3 className="text-base font-bold text-white mb-4">Members</h3>
          <div className="overflow-hidden rounded-xl border border-neutral-800">
            <Table>
              <TableHeader>
                <TableRow className="border-neutral-800 hover:bg-transparent">
                  <TableHead className="text-xs font-semibold text-neutral-400">Name</TableHead>
                  <TableHead className="text-xs font-semibold text-neutral-400">Email</TableHead>
                  <TableHead className="text-xs font-semibold text-neutral-400">Role</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {org.members.map((m) => (
                  <TableRow key={m.id} className="border-neutral-800 hover:bg-neutral-950/60">
                    <TableCell className="text-xs font-semibold text-white">{m.name}</TableCell>
                    <TableCell className="text-[11px] font-mono text-neutral-400">{m.email}</TableCell>
                    <TableCell>
                      <span className="rounded-md border border-neutral-800 bg-neutral-950 px-2 py-0.5 text-[10px] font-medium text-neutral-300">
                        {m.role}
                      </span>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>

        <div className="rounded-2xl border border-neutral-800 bg-neutral-900 p-6 shadow-2xs">
          <div className="flex items-center gap-2 mb-4">
            <LogIn className="size-4 text-neutral-400" />
            <h3 className="text-base font-bold text-white">Recent Login Activity</h3>
          </div>
          <div className="space-y-2">
            {org.recentLogins.length === 0 && (
              <p className="text-xs text-neutral-500">No login activity recorded yet.</p>
            )}
            {org.recentLogins.map((login) => (
              <div
                key={login.id}
                className="flex items-center justify-between rounded-xl border border-neutral-800 bg-neutral-950 px-4 py-2.5"
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`size-1.5 rounded-full ${login.success ? "bg-emerald-500" : "bg-rose-500"}`}
                  />
                  <span className="text-xs font-medium text-neutral-200">{login.email}</span>
                </div>
                <span className="text-[11px] text-neutral-500 font-mono">
                  {formatDistanceToNow(login.createdAt, { addSuffix: true })}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-neutral-800 bg-neutral-900 p-6 shadow-2xs">
          <h3 className="text-base font-bold text-white mb-4">Lead Sources</h3>
          <div className="overflow-hidden rounded-xl border border-neutral-800">
            <Table>
              <TableHeader>
                <TableRow className="border-neutral-800 hover:bg-transparent">
                  <TableHead className="text-xs font-semibold text-neutral-400">Name</TableHead>
                  <TableHead className="text-xs font-semibold text-neutral-400">Type</TableHead>
                  <TableHead className="text-xs font-semibold text-neutral-400">Status</TableHead>
                  <TableHead className="text-xs font-semibold text-neutral-400">Last lead</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {org.sources.map((s) => (
                  <TableRow key={s.id} className="border-neutral-800 hover:bg-neutral-950/60">
                    <TableCell className="text-xs font-semibold text-white">{s.name}</TableCell>
                    <TableCell>
                      <span className="rounded-md border border-neutral-800 bg-neutral-950 px-2 py-0.5 text-[10px] font-medium text-neutral-300">
                        {s.type.replace(/_/g, " ")}
                      </span>
                    </TableCell>
                    <TableCell className="text-[11px] text-neutral-400">
                      {s.active ? "Active" : "Paused"}
                    </TableCell>
                    <TableCell className="text-[11px] font-mono text-neutral-500">
                      {s.lastLeadAt ? formatDistanceToNow(s.lastLeadAt, { addSuffix: true }) : "—"}
                    </TableCell>
                  </TableRow>
                ))}
                {org.sources.length === 0 && (
                  <TableRow className="border-neutral-800 hover:bg-transparent">
                    <TableCell colSpan={4} className="text-center text-xs text-neutral-500 py-6">
                      No sources connected.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </div>

        <div className="rounded-2xl border border-neutral-800 bg-neutral-900 p-6 shadow-2xs">
          <h3 className="text-base font-bold text-white mb-4">API Keys</h3>
          <div className="overflow-hidden rounded-xl border border-neutral-800">
            <Table>
              <TableHeader>
                <TableRow className="border-neutral-800 hover:bg-transparent">
                  <TableHead className="text-xs font-semibold text-neutral-400">Name</TableHead>
                  <TableHead className="text-xs font-semibold text-neutral-400">Prefix</TableHead>
                  <TableHead className="text-xs font-semibold text-neutral-400">Status</TableHead>
                  <TableHead className="text-xs font-semibold text-neutral-400">Last used</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {org.apiKeys.map((k) => (
                  <TableRow key={k.id} className="border-neutral-800 hover:bg-neutral-950/60">
                    <TableCell className="text-xs font-semibold text-white">{k.name}</TableCell>
                    <TableCell className="text-[11px] font-mono text-neutral-400">{k.prefix}…</TableCell>
                    <TableCell className="text-[11px] text-neutral-400">
                      {k.revokedAt ? "Revoked" : "Active"}
                    </TableCell>
                    <TableCell className="text-[11px] font-mono text-neutral-500">
                      {k.lastUsedAt ? formatDistanceToNow(k.lastUsedAt, { addSuffix: true }) : "Never"}
                    </TableCell>
                  </TableRow>
                ))}
                {org.apiKeys.length === 0 && (
                  <TableRow className="border-neutral-800 hover:bg-transparent">
                    <TableCell colSpan={4} className="text-center text-xs text-neutral-500 py-6">
                      No API keys created.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      </div>
    </div>
  )
}
