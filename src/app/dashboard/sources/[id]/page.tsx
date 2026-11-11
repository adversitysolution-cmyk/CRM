import { notFound, redirect } from "next/navigation"
import { prisma } from "@/lib/db"
import type { Metadata } from "next"
import { requireOrg, requireNonTelecaller } from "@/lib/auth"
import { getSourceForOrg, getRecentLeadsForSource } from "@/lib/queries/sources"
import { listPipelinesForOrg } from "@/lib/queries/pipelines"
import { getAssignableMembersForOrg } from "@/lib/queries/calls"
import { env } from "@/lib/env"
import { decrypt } from "@/lib/crypto"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Badge } from "@/components/ui/badge"
import { SOURCE_TYPE_META } from "@/components/sources/source-types"
import { SourceSetupTab } from "@/components/sources/source-setup-tab"
import { SourceRecentLeads } from "@/components/sources/source-recent-leads"
import { SourceSettingsTab } from "@/components/sources/source-settings-tab"
import { formatInZone } from "@/lib/timezone"

export const metadata: Metadata = { title: "Source" }

export default async function SourceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { organization, membership } = await requireOrg()
  requireNonTelecaller(membership)
  const { id } = await params
  const source = await getSourceForOrg(organization.id, id)
  if (!source) notFound()
  if (source.type === "FORM") {
    const form = await prisma.leadForm.findFirst({ where: { sourceId: source.id, deletedAt: null }, select: { id: true } })
    if (form) redirect(`/dashboard/forms/${form.id}`)
    notFound()
  }

  const [recentLeads, pipelines, assignableMembers] = await Promise.all([
    getRecentLeadsForSource(organization.id, id),
    listPipelinesForOrg(organization.id),
    getAssignableMembersForOrg(organization.id),
  ])

  const meta = SOURCE_TYPE_META[source.type]
  const webhookUrl = `${env.APP_URL}/api/hooks/${source.token}`
  const googleAdsKey =
    source.type === "GOOGLE_ADS" && source.credentialsEnc ? decrypt(source.credentialsEnc) : null

  const status = !source.active
    ? { label: "Paused", variant: "outline" as const }
    : source._count.leads === 0
      ? { label: "Waiting for first lead", variant: "secondary" as const }
      : { label: "Active", variant: "default" as const }

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <div className="bg-muted flex size-10 items-center justify-center rounded-md">
          <meta.icon className="size-5" />
        </div>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{source.name}</h1>
          <p className="text-muted-foreground text-sm">{meta.label}</p>
        </div>
        <Badge variant={status.variant} className="ml-auto">
          {status.label}
        </Badge>
      </div>

      {source.lastLeadAt && (
        <p className="text-muted-foreground text-sm">
          Last lead received {formatInZone(source.lastLeadAt, organization.timezone)}
        </p>
      )}

      <Tabs defaultValue="setup">
        <TabsList>
          <TabsTrigger value="setup">Setup</TabsTrigger>
          <TabsTrigger value="recent">Recent leads</TabsTrigger>
          <TabsTrigger value="settings">Settings</TabsTrigger>
        </TabsList>
        <TabsContent value="setup" className="space-y-4">
          <SourceSetupTab
            sourceId={source.id}
            type={source.type}
            webhookUrl={webhookUrl}
            googleAdsKey={googleAdsKey}
            appUrl={env.APP_URL}
          />
        </TabsContent>
        <TabsContent value="recent">
          <SourceRecentLeads leads={recentLeads} timeZone={organization.timezone} />
        </TabsContent>
        <TabsContent value="settings">
          <SourceSettingsTab
            sourceId={source.id}
            name={source.name}
            active={source.active}
            pipelines={pipelines.map((p) => ({ id: p.id, name: p.name, isDefault: p.isDefault }))}
            currentPipelineId={source.pipelineId}
            members={assignableMembers.map((m) => ({ id: m.user.id, name: m.user.name }))}
            currentDefaultAssigneeId={source.defaultAssigneeId}
          />
        </TabsContent>
      </Tabs>
    </div>
  )
}
