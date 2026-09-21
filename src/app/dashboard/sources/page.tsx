import Link from "next/link"
import type { Metadata } from "next"
import { Plus, Radio } from "lucide-react"
import { requireOrg } from "@/lib/auth"
import { listSourcesForOrg } from "@/lib/queries/sources"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { EmptyState } from "@/components/empty-state"
import { SOURCE_TYPE_META } from "@/components/sources/source-types"
import { formatInZone } from "@/lib/timezone"

export const metadata: Metadata = { title: "Sources" }

export default async function SourcesPage() {
  const { organization } = await requireOrg()
  const sources = await listSourcesForOrg(organization.id)

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Sources</h1>
          <p className="text-muted-foreground text-sm">
            Where your leads come from.
          </p>
        </div>
        <Button asChild>
          <Link href="/dashboard/sources/new">
            <Plus className="size-4" />
            Add source
          </Link>
        </Button>
      </div>

      {sources.length === 0 ? (
        <EmptyState
          icon={Radio}
          title="No sources connected yet"
          description="Connect Meta, Google Forms, Microsoft Forms, Google Ads or any website form to start collecting leads."
          action={
            <Button asChild>
              <Link href="/dashboard/sources/new">Add your first source</Link>
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {sources.map((source) => {
            const meta = SOURCE_TYPE_META[source.type]
            const Icon = meta.icon
            const status = !source.active
              ? { label: "Paused", variant: "outline" as const }
              : source._count.leads === 0
                ? { label: "Waiting for first lead", variant: "secondary" as const }
                : { label: "Active", variant: "default" as const }

            return (
              <Link key={source.id} href={`/dashboard/sources/${source.id}`}>
                <Card className="hover:border-primary/50 h-full transition-colors">
                  <CardHeader className="flex flex-row items-center gap-3 space-y-0">
                    <div className="bg-muted flex size-9 items-center justify-center rounded-md">
                      <Icon className="size-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <CardTitle className="truncate text-base">{source.name}</CardTitle>
                      <p className="text-muted-foreground text-xs">{meta.label}</p>
                    </div>
                  </CardHeader>
                  <CardContent className="flex items-center justify-between">
                    <Badge variant={status.variant}>{status.label}</Badge>
                    <div className="text-muted-foreground text-right text-xs">
                      <p>{source._count.leads} leads</p>
                      {source.lastLeadAt && (
                        <p>Last: {formatInZone(source.lastLeadAt, organization.timezone)}</p>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}
