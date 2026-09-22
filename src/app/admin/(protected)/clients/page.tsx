import Link from "next/link"
import type { Metadata } from "next"
import { Search, ArrowRight } from "lucide-react"
import { listOrganizationsForAdmin } from "@/lib/queries/admin"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Input } from "@/components/ui/input"
import { format } from "date-fns"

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
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-white">Clients</h1>
        <p className="text-xs sm:text-sm text-neutral-400 mt-1">
          {orgs.length} workspace{orgs.length === 1 ? "" : "s"} on the platform.
        </p>
      </div>

      <form className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-neutral-500" />
        <Input
          name="q"
          defaultValue={q ?? ""}
          placeholder="Search by client name or owner email…"
          className="h-10 rounded-xl border-neutral-800 bg-neutral-900 pl-9 text-sm text-white placeholder:text-neutral-500 focus:border-rose-500 focus:ring-1 focus:ring-rose-500"
        />
      </form>

      <div className="rounded-2xl border border-neutral-800 bg-neutral-900 shadow-2xs overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="border-neutral-800 hover:bg-transparent">
              <TableHead className="text-xs font-semibold text-neutral-400">Client</TableHead>
              <TableHead className="text-xs font-semibold text-neutral-400">Owner</TableHead>
              <TableHead className="text-right text-xs font-semibold text-neutral-400">Sources</TableHead>
              <TableHead className="text-right text-xs font-semibold text-neutral-400">Leads</TableHead>
              <TableHead className="text-right text-xs font-semibold text-neutral-400">API keys</TableHead>
              <TableHead className="text-right text-xs font-semibold text-neutral-400">API calls</TableHead>
              <TableHead className="text-xs font-semibold text-neutral-400">Created</TableHead>
              <TableHead className="text-right text-xs font-semibold text-neutral-400" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {orgs.map((org) => (
              <TableRow key={org.id} className="border-neutral-800 hover:bg-neutral-950/60">
                <TableCell className="font-semibold text-white text-xs">{org.name}</TableCell>
                <TableCell className="text-neutral-400 font-mono text-[11px]">
                  {org.owner?.email ?? "—"}
                </TableCell>
                <TableCell className="text-right tabular-nums text-xs font-bold text-neutral-200">
                  {org.sourceCount}
                </TableCell>
                <TableCell className="text-right tabular-nums text-xs font-bold text-neutral-200">
                  {org.leadCount}
                </TableCell>
                <TableCell className="text-right tabular-nums text-xs font-bold text-neutral-200">
                  {org.apiKeyCount}
                </TableCell>
                <TableCell className="text-right tabular-nums text-xs font-bold text-neutral-200">
                  {org.apiCallCount}
                </TableCell>
                <TableCell className="text-neutral-500 text-[11px] font-mono">
                  {format(org.createdAt, "MMM d, yyyy")}
                </TableCell>
                <TableCell className="text-right">
                  <Link
                    href={`/admin/clients/${org.id}`}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-400 hover:text-rose-300"
                  >
                    View
                    <ArrowRight className="size-3" />
                  </Link>
                </TableCell>
              </TableRow>
            ))}
            {orgs.length === 0 && (
              <TableRow className="border-neutral-800 hover:bg-transparent">
                <TableCell colSpan={8} className="text-center text-xs text-neutral-500 py-8">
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
