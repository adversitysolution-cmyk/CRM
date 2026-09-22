import Link from "next/link"
import type { Metadata } from "next"
import {
  Building2,
  Users,
  Radio,
  KeyRound,
  Activity,
  Gauge,
  LogIn,
  UserPlus,
  ArrowRight,
  Trash2,
} from "lucide-react"
import { getPlatformStats, getApiCallsPerDay } from "@/lib/queries/admin"
import { AdminStatCard } from "@/components/admin/admin-stat-card"
import { AdminApiCallsChart } from "@/components/admin/admin-api-calls-chart"
import { Button } from "@/components/ui/button"
import { formatDistanceToNow } from "date-fns"

export const metadata: Metadata = { title: "Admin Overview — LeadHub" }

export default async function AdminOverviewPage() {
  const [stats, chartData] = await Promise.all([getPlatformStats(), getApiCallsPerDay()])

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-white">Platform Overview</h1>
          <p className="text-xs sm:text-sm text-neutral-400 mt-1">
            Usage and activity across every LeadHub client.
          </p>
        </div>
        <Button
          asChild
          className="rounded-xl bg-rose-600 text-white hover:bg-rose-500 shadow-sm text-xs font-semibold h-10 px-4"
        >
          <Link href="/admin/clients">
            <Building2 className="size-3.5 mr-1.5" />
            View all clients
          </Link>
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <AdminStatCard label="Total clients" value={stats.totalClients} icon={Building2} />
        <AdminStatCard label="Total users" value={stats.totalUsers} icon={Users} />
        <AdminStatCard label="Total sources" value={stats.totalSources} icon={Radio} />
        <AdminStatCard label="Active API keys" value={stats.totalApiKeys} icon={KeyRound} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <AdminStatCard label="API calls (24h)" value={stats.apiCalls.today} icon={Activity} />
        <AdminStatCard label="API calls (7d)" value={stats.apiCalls.last7} icon={Activity} />
        <AdminStatCard label="API calls (all-time)" value={stats.apiCalls.allTime} icon={Activity} />
        <AdminStatCard
          label="Avg latency (7d)"
          value={`${stats.avgLatencyMs} ms`}
          icon={Gauge}
          hint="Mean response time across all client API calls"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <AdminStatCard
          label="Successful logins (24h)"
          value={stats.loginsToday}
          icon={LogIn}
          hint={`${stats.failedLoginsToday} failed attempts in the same window`}
        />
        <AdminStatCard label="New signups (24h)" value={stats.signupsToday} icon={UserPlus} />
      </div>

      <div className="rounded-2xl border border-neutral-800 bg-neutral-900 p-6 shadow-2xs">
        <div className="mb-4">
          <h3 className="text-base font-bold text-white">API Calls Per Day</h3>
          <p className="text-xs text-neutral-500">Trailing 14-day request volume, all clients combined</p>
        </div>
        <AdminApiCallsChart data={chartData} />
      </div>

      {stats.recentDeletions.length > 0 && (
        <div className="rounded-2xl border border-neutral-800 bg-neutral-900 p-6 shadow-2xs">
          <div className="mb-4 flex items-center gap-2">
            <Trash2 className="size-4 text-rose-400" />
            <h3 className="text-base font-bold text-white">Recent Client Deletions</h3>
          </div>
          <div className="space-y-2">
            {stats.recentDeletions.map((entry) => (
              <div
                key={entry.id}
                className="flex items-center justify-between rounded-xl border border-neutral-800 bg-neutral-950 px-4 py-3"
              >
                <div>
                  <p className="text-xs font-semibold text-white">{entry.targetOrgName}</p>
                  {entry.targetOrgEmail && (
                    <p className="text-[11px] text-neutral-500">{entry.targetOrgEmail}</p>
                  )}
                </div>
                <span className="text-[11px] text-neutral-500 font-mono">
                  {formatDistanceToNow(entry.createdAt, { addSuffix: true })}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex justify-end">
        <Button asChild variant="outline" size="sm" className="rounded-xl border-neutral-800 bg-neutral-900 text-neutral-300 text-xs font-medium hover:bg-neutral-800 hover:text-white">
          <Link href="/admin/clients">
            <span>Manage clients</span>
            <ArrowRight className="ml-1 size-3.5" />
          </Link>
        </Button>
      </div>
    </div>
  )
}
