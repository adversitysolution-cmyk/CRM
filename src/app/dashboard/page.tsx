import Link from "next/link"
import type { Metadata } from "next"
import { CheckCircle2, Circle, Radio, Users, TrendingUp, CalendarDays } from "lucide-react"
import { requireOrg } from "@/lib/auth"
import { getOverviewStats, getLeadsPerDay, getLeadsBySource, getRecentLeads } from "@/lib/queries/stats"
import { StatCard } from "@/components/stat-card"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { LeadsChart } from "@/components/leads-chart"
import { formatInZone } from "@/lib/timezone"

export const metadata: Metadata = { title: "Overview" }

export default async function DashboardOverviewPage() {
  const { organization } = await requireOrg()

  const sources = await getLeadsBySource(organization.id)
  const hasSource = sources.length > 0

  if (!hasSource) {
    return <OnboardingChecklist hasSource={false} hasLead={false} />
  }

  const [stats, chartData, recentLeads] = await Promise.all([
    getOverviewStats(organization.id, organization.timezone),
    getLeadsPerDay(organization.id, organization.timezone),
    getRecentLeads(organization.id),
  ])

  if (stats.total === 0) {
    return <OnboardingChecklist hasSource={true} hasLead={false} />
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Overview</h1>
        <p className="text-muted-foreground text-sm">
          What&apos;s happening across {organization.name}.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total leads" value={stats.total} icon={Users} />
        <StatCard label="Today" value={stats.today} icon={CalendarDays} />
        <StatCard label="Last 7 days" value={stats.last7} icon={TrendingUp} />
        <StatCard label="Last 30 days" value={stats.last30} icon={TrendingUp} />
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>Leads per day</CardTitle>
            <CardDescription>Last 14 days</CardDescription>
          </CardHeader>
          <CardContent>
            <LeadsChart data={chartData} />
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>By source</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Source</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead className="text-right">Leads</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sources.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell className="font-medium">{s.name}</TableCell>
                    <TableCell>
                      <Badge variant="secondary">{s.type.replace(/_/g, " ")}</Badge>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{s.count}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Recent leads</CardTitle>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link href="/dashboard/leads">View all</Link>
          </Button>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Received</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Source</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {recentLeads.map((lead) => (
                <TableRow key={lead.id}>
                  <TableCell className="text-muted-foreground text-sm">
                    {formatInZone(lead.receivedAt, organization.timezone)}
                  </TableCell>
                  <TableCell>{lead.name ?? "—"}</TableCell>
                  <TableCell>{lead.email ?? "—"}</TableCell>
                  <TableCell>
                    <Badge variant="secondary">{lead.sourceName}</Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}

function OnboardingChecklist({ hasSource, hasLead }: { hasSource: boolean; hasLead: boolean }) {
  const steps = [
    { label: "Company created", done: true },
    { label: "Connect your first lead source", done: hasSource },
    { label: "Receive your first lead", done: hasLead },
  ]

  return (
    <div className="mx-auto max-w-lg space-y-6 py-8">
      <div className="text-center">
        <h1 className="text-2xl font-semibold tracking-tight">Welcome to LeadHub</h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Three steps to your first lead.
        </p>
      </div>
      <Card>
        <CardContent className="space-y-4 pt-6">
          {steps.map((step) => (
            <div key={step.label} className="flex items-center gap-3">
              {step.done ? (
                <CheckCircle2 className="text-primary size-5 shrink-0" />
              ) : (
                <Circle className="text-muted-foreground size-5 shrink-0" />
              )}
              <span className={step.done ? "text-muted-foreground line-through" : ""}>
                {step.label}
              </span>
            </div>
          ))}
          {!hasSource && (
            <Button asChild className="w-full">
              <Link href="/dashboard/sources/new">
                <Radio className="size-4" />
                Connect your first lead source
              </Link>
            </Button>
          )}
          {hasSource && !hasLead && (
            <p className="text-muted-foreground text-center text-sm">
              Waiting for your first lead to arrive…
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
