import Link from "next/link"
import type { Metadata } from "next"
import { Plus, Radio, ArrowRight } from "lucide-react"
import { requireOrg, requireNonTelecaller } from "@/lib/auth"
import { listSourcesForOrg } from "@/lib/queries/sources"
import { Button } from "@/components/ui/button"
import { EmptyState } from "@/components/empty-state"
import { SOURCE_TYPE_META } from "@/components/sources/source-types"
import { AutoRefresh } from "@/components/leads/auto-refresh"

export const metadata: Metadata = { title: "Sources" }

export default async function SourcesPage() {
  const { organization, membership } = await requireOrg()
  requireNonTelecaller(membership)
  const sources = (await listSourcesForOrg(organization.id)).filter(
    (source) => !source.leadForm?.deletedAt,
  )

  return (
    <div className="space-y-6">
      <AutoRefresh intervalMs={10_000} />
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground">Lead Sources</h1>
          <p className="text-xs sm:text-sm text-neutral-600 mt-1">
            Connected channels collecting leads into {organization.name}.
          </p>
        </div>
        <Button asChild className="rounded-xl bg-brand text-white hover:bg-brand-700 shadow-sm text-xs font-semibold h-10 px-4">
          <Link href="/dashboard/sources/new">
            <Plus className="size-3.5 mr-1.5" />
            Add source
          </Link>
        </Button>
      </div>

      {sources.length === 0 ? (
        <EmptyState
          icon={Radio}
          title="No sources connected yet"
          description="Connect Meta, Google Forms, Microsoft Forms, Google Ads, or any website form to start collecting leads."
          action={
            <Button asChild className="rounded-xl bg-brand text-white hover:bg-brand-700">
              <Link href="/dashboard/sources/new">Add your first source</Link>
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {sources.map((source) => {
            const meta = SOURCE_TYPE_META[source.type]
            const Icon = meta.icon

            return (
              <Link key={source.id} href={source.leadForm ? `/dashboard/forms/${source.leadForm.id}` : `/dashboard/sources/${source.id}`} className="group block">
                <div className="rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs transition-all hover:border-neutral-400 hover:shadow-xs h-full flex flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between">
                      <div className="flex size-10 items-center justify-center rounded-xl border border-[#E5EBFA] bg-[#F5F8FF] text-neutral-800">
                        <Icon className="size-5" />
                      </div>
                      <span className="rounded-md border border-[#DCE3F5] bg-[#ECF1FF] px-2 py-0.5 text-[10px] font-semibold text-neutral-700">
                        {meta.label}
                      </span>
                    </div>

                    <div className="mt-4">
                      <h3 className="text-base font-bold text-foreground group-hover:text-neutral-700 transition-colors">
                        {source.name}
                      </h3>
                      <p className="text-xs text-neutral-500 mt-0.5 font-mono">
                        {source.type}
                      </p>
                    </div>
                  </div>

                  <div className="mt-5 pt-3.5 border-t border-[#E5EBFA] flex items-center justify-between text-xs">
                    <span className="font-bold text-foreground tabular-nums">
                      {source._count.leads} {source._count.leads === 1 ? "lead" : "leads"}
                    </span>
                    <span className="text-[11px] text-neutral-500 flex items-center gap-1 group-hover:text-foreground transition-colors">
                      Configure <ArrowRight className="size-3" />
                    </span>
                  </div>
                </div>
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}
