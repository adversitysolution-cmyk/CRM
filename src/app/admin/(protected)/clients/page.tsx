import Link from "next/link"
import type { Metadata } from "next"
import { Search, ArrowRight, UserPlus } from "lucide-react"
import { listOrganizationsForAdmin } from "@/lib/queries/admin"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { format } from "date-fns"

const STATUS_STYLES: Record<string, string> = {
  ACTIVE: "border-emerald-200 bg-emerald-50 text-emerald-700",
  PAST_DUE: "border-amber-200 bg-amber-50 text-amber-700",
  SUSPENDED: "border-red-200 bg-red-50 text-red-700",
}

export const metadata: Metadata = { title: "Clients — LeadHub Admin" }

export default async function AdminClientsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>
}) {
  const { q } = await searchParams
  const orgs = await listOrganizationsForAdmin(q)

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-neutral-900">Clients</h1>
          <p className="text-xs sm:text-sm text-neutral-600 mt-1">
            {orgs.length} workspace{orgs.length === 1 ? "" : "s"} currently registered on the platform.
          </p>
        </div>
        <Button asChild className="rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white text-xs font-semibold h-10 px-4 shadow-2xs">
          <Link href="/admin/clients/new">
            <UserPlus className="size-3.5 mr-1.5" />
            New client
          </Link>
        </Button>
      </div>

      <form className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-neutral-400" />
        <Input
          name="q"
          defaultValue={q ?? ""}
          placeholder="Search by client name or owner email…"
          className="h-10 rounded-xl border-[#D8D5CD] bg-white pl-9 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-900 focus:ring-1 focus:ring-neutral-900 shadow-2xs"
        />
      </form>

      <div className="rounded-2xl border border-[#E2DFD8] bg-white shadow-2xs overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="border-b border-[#ECE9E2] bg-[#FAF8F5] hover:bg-transparent">
              <TableHead className="text-xs font-semibold text-neutral-600">Client</TableHead>
              <TableHead className="text-xs font-semibold text-neutral-600">Status</TableHead>
              <TableHead className="text-xs font-semibold text-neutral-600">Owner</TableHead>
              <TableHead className="text-right text-xs font-semibold text-neutral-600">Sources</TableHead>
              <TableHead className="text-right text-xs font-semibold text-neutral-600">Leads</TableHead>
              <TableHead className="text-right text-xs font-semibold text-neutral-600">API keys</TableHead>
              <TableHead className="text-right text-xs font-semibold text-neutral-600">API calls</TableHead>
              <TableHead className="text-xs font-semibold text-neutral-600">Created</TableHead>
              <TableHead className="text-right text-xs font-semibold text-neutral-600" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {orgs.map((org) => (
              <TableRow key={org.id} className="border-b border-[#F0EDE6] hover:bg-[#FAF8F5]">
                <TableCell className="font-semibold text-neutral-900 text-xs">{org.name}</TableCell>
                <TableCell>
                  <span className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${STATUS_STYLES[org.subscriptionStatus] ?? STATUS_STYLES.ACTIVE}`}>
                    {org.subscriptionStatus.replace(/_/g, " ")}
                  </span>
                </TableCell>
                <TableCell className="text-neutral-600 font-mono text-[11px]">
                  {org.owner?.email ?? "—"}
                </TableCell>
                <TableCell className="text-right tabular-nums text-xs font-bold text-neutral-800">
                  {org.sourceCount}
                </TableCell>
                <TableCell className="text-right tabular-nums text-xs font-bold text-neutral-800">
                  {org.leadCount}
                </TableCell>
                <TableCell className="text-right tabular-nums text-xs font-bold text-neutral-800">
                  {org.apiKeyCount}
                </TableCell>
                <TableCell className="text-right tabular-nums text-xs font-bold text-neutral-800">
                  {org.apiCallCount}
                </TableCell>
                <TableCell className="text-neutral-500 text-[11px] font-mono">
                  {format(org.createdAt, "MMM d, yyyy")}
                </TableCell>
                <TableCell className="text-right">
                  <Link
                    href={`/admin/clients/${org.id}`}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-neutral-900 hover:text-neutral-600 hover:underline"
                  >
                    View
                    <ArrowRight className="size-3" />
                  </Link>
                </TableCell>
              </TableRow>
            ))}
            {orgs.length === 0 && (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={9} className="text-center text-xs text-neutral-500 py-8">
                  No clients match your search.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
