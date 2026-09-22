import { notFound } from "next/navigation"
import type { Metadata } from "next"
import { Phone, Mail, Clock, User as UserIcon } from "lucide-react"
import { requireOrg } from "@/lib/auth"
import { getLeadCallDetail, getTelecallersForOrg } from "@/lib/queries/calls"
import { StageBadge } from "@/components/calls/stage-badge"
import { LogCallForm } from "@/components/calls/log-call-form"
import { AiScriptPanel } from "@/components/calls/ai-script-panel"
import { ReassignLeadForm } from "@/components/calls/reassign-lead-form"
import { OUTCOME_LABEL } from "@/lib/lead-stage"
import { formatDistanceToNow, format } from "date-fns"

export const metadata: Metadata = { title: "Call Lead" }

export default async function CallLeadPage({ params }: { params: Promise<{ id: string }> }) {
  const { organization, user, membership } = await requireOrg()
  const { id } = await params

  const lead = await getLeadCallDetail(organization.id, id)
  if (!lead) notFound()

  const canManageAll = membership.role === "OWNER" || membership.role === "ADMIN"
  const isOwnLead = lead.assignedToId === user.id
  if (!canManageAll && !isOwnLead) notFound()

  const telecallers = canManageAll ? await getTelecallersForOrg(organization.id) : []
  const dataFields = Object.entries(lead.data as Record<string, unknown>).filter(
    ([, v]) => typeof v === "string" || typeof v === "number"
  )

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-extrabold tracking-tight text-neutral-900">{lead.name ?? "Unnamed lead"}</h1>
            <StageBadge stage={lead.stage} />
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-neutral-600">
            {lead.phone && (
              <span className="flex items-center gap-1.5">
                <Phone className="size-3.5" /> {lead.phone}
              </span>
            )}
            {lead.email && (
              <span className="flex items-center gap-1.5">
                <Mail className="size-3.5" /> {lead.email}
              </span>
            )}
            <span className="flex items-center gap-1.5">
              <Clock className="size-3.5" /> Received {formatDistanceToNow(lead.receivedAt, { addSuffix: true })}
            </span>
          </div>
        </div>

        {canManageAll && (
          <ReassignLeadForm
            leadId={lead.id}
            currentAssigneeId={lead.assignedToId}
            telecallers={telecallers.map((t) => ({ id: t.userId, name: t.user.name }))}
          />
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="lg:col-span-3 space-y-6">
          <div className="rounded-2xl border border-[#E2DFD8] bg-white p-6 shadow-2xs">
            <h3 className="text-base font-bold text-neutral-900 mb-4">Log a call</h3>
            <LogCallForm leadId={lead.id} />
          </div>

          <div className="rounded-2xl border border-[#E2DFD8] bg-white p-6 shadow-2xs">
            <h3 className="text-base font-bold text-neutral-900 mb-4">Call history</h3>
            {lead.callLogs.length === 0 ? (
              <p className="text-xs text-neutral-500">No calls logged yet. Log the first one above.</p>
            ) : (
              <div className="space-y-3">
                {lead.callLogs.map((call) => (
                  <div key={call.id} className="rounded-xl border border-[#ECE9E2] bg-[#FAF8F5] p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-neutral-900">{OUTCOME_LABEL[call.outcome] ?? call.outcome}</span>
                      <span className="text-[11px] text-neutral-500 font-mono">
                        {format(call.createdAt, "MMM d, yyyy · h:mm a")}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-neutral-500">
                      by {call.calledBy.name} · moved to <StageBadge stage={call.stageAfter} />
                      {call.nextFollowUpAt && ` · follow up ${format(call.nextFollowUpAt, "MMM d")}`}
                    </p>
                    {call.notes && <p className="mt-2 text-xs text-neutral-700 leading-relaxed">{call.notes}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-2 space-y-6">
          <AiScriptPanel leadId={lead.id} initialScript={lead.aiScript} />

          <div className="rounded-2xl border border-[#E2DFD8] bg-white p-6 shadow-2xs">
            <h3 className="text-base font-bold text-neutral-900 mb-3">Lead details</h3>
            <dl className="space-y-2 text-xs">
              <div className="flex justify-between">
                <dt className="text-neutral-500">Source</dt>
                <dd className="font-semibold text-neutral-900">{lead.sourceName}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-neutral-500">Assigned to</dt>
                <dd className="font-semibold text-neutral-900 flex items-center gap-1">
                  <UserIcon className="size-3" /> {lead.assignedTo?.name ?? "Unassigned"}
                </dd>
              </div>
              {dataFields.map(([key, value]) => (
                <div key={key} className="flex justify-between gap-3">
                  <dt className="text-neutral-500 truncate">{key}</dt>
                  <dd className="font-semibold text-neutral-900 text-right truncate">{String(value)}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </div>
    </div>
  )
}
