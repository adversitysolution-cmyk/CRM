import Link from "next/link"
import { notFound } from "next/navigation"
import type { Metadata } from "next"
import {
  Phone,
  Mail,
  Clock,
  User as UserIcon,
  ChevronLeft,
} from "lucide-react"
import { requireOrg } from "@/lib/auth"
import { getLeadCallDetail, getAssignableMembersForOrg } from "@/lib/queries/calls"
import { stageAllows } from "@/lib/stage"
import { PipelineStageBadge } from "@/components/calls/pipeline-stage-badge"
import { LogCallForm } from "@/components/calls/log-call-form"
import { AiScriptPanel } from "@/components/calls/ai-script-panel"
import { ReassignLeadForm } from "@/components/calls/reassign-lead-form"
import { CallLeadButton } from "@/components/calls/call-lead-button"
import { MessageLeadPanel } from "@/components/calls/message-lead-panel"
import { QuotationPanel } from "@/components/calls/quotation-panel"
import { MeetingPanel } from "@/components/calls/meeting-panel"
import { PaymentPanel } from "@/components/calls/payment-panel"
import { ActivityTimeline } from "@/components/calls/activity-timeline"
import { EditLeadDialog } from "@/components/calls/edit-lead-dialog"
import { QuickNoteForm } from "@/components/calls/quick-note-form"
import { LeadValueEstimateForm } from "@/components/calls/lead-value-estimate-form"
import { LeadHealthBadge } from "@/components/calls/lead-health-badge"
import { QualificationForm } from "@/components/calls/qualification-form"
import { classifyLeadHealth } from "@/lib/lead-health"
import { computeLeadScore } from "@/lib/lead-score"
import { isLeadQualified } from "@/lib/qualification"
import { maskPhone } from "@/lib/mask"
import { formatDistanceToNow } from "date-fns"

export const metadata: Metadata = { title: "Lead" }

export default async function CallLeadPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { organization, user, membership } = await requireOrg()
  const { id } = await params

  const lead = await getLeadCallDetail(organization.id, id)
  if (!lead) notFound()

  const canManageAll =
    membership.role === "OWNER" || membership.role === "ADMIN"
  // Telecaller and Member are both "individual worker" roles now — a Member
  // (e.g. a Business Developer, manually assigned from the Leads page) works
  // their assigned leads exactly like a Telecaller does. Owner/Admin never
  // work a lead directly.
  const isWorker = membership.role === "TELECALLER" || membership.role === "MEMBER"
  const isOwnLead = lead.assignedToId === user.id
  if (!canManageAll && !isOwnLead) notFound()

  // Only the assigned worker (Telecaller or Member) operates the lead (calls,
  // messages, logs outcomes). Owners/admins get a read-only history and can
  // reassign, but don't call/message — that's the assignee's job, not
  // something the workspace itself does.
  const canOperate = isWorker && isOwnLead
  const canEdit = canOperate || canManageAll
  const canSeeRawPhone = canManageAll
  const { health, reason: healthReason } = classifyLeadHealth({
    receivedAt: lead.receivedAt,
    lastContactedAt: lead.lastContactedAt,
    nextFollowUpAt: lead.nextFollowUpAt,
    stageEnteredAt: lead.stageChanges[0]?.createdAt ?? lead.receivedAt,
  })
  const score = computeLeadScore({
    value: lead.value !== null ? Number(lead.value) : null,
    sourceType: lead.sourceType,
    isQualified: isLeadQualified(lead),
    health,
  })
  const assignableMembers = canManageAll
    ? await getAssignableMembersForOrg(organization.id)
    : []
  const dataFields = Object.entries(
    lead.data as Record<string, unknown>,
  ).filter(([, v]) => typeof v === "string" || typeof v === "number")
  const allowWhatsApp = stageAllows(lead.pipelineStage, "WHATSAPP", organization.plan)
  const allowEmail = stageAllows(lead.pipelineStage, "EMAIL", organization.plan)
  const allowQuotation = stageAllows(lead.pipelineStage, "QUOTATION", organization.plan)
  const quotations = lead.quotations.map((q) => ({
    id: q.id,
    number: q.number,
    status: q.status,
    taxRate: q.taxRate ? Number(q.taxRate) : null,
    discount: q.discount ? Number(q.discount) : null,
    notes: q.notes,
    createdAt: q.createdAt,
    lines: q.lines.map((l) => ({ id: l.id, description: l.description, quantity: l.quantity, unitPrice: Number(l.unitPrice) })),
    statusChanges: q.statusChanges.map((c) => ({
      id: c.id,
      fromStatus: c.fromStatus,
      toStatus: c.toStatus,
      createdAt: c.createdAt,
      changedBy: { name: c.changedBy.name },
    })),
  }))
  const allowMeeting = stageAllows(lead.pipelineStage, "MEETING", organization.plan)
  const allowPayment = stageAllows(lead.pipelineStage, "PAYMENT", organization.plan)
  const payments = lead.payments.map((p) => ({
    id: p.id,
    amount: Number(p.amount),
    currency: p.currency,
    method: p.method,
    reference: p.reference,
    receivedAt: p.receivedAt,
    createdAt: p.createdAt,
    recordedBy: { name: p.recordedBy.name },
  }))

  return (
    <div className="space-y-6">
      <Link
        href="/dashboard/calls"
        className="inline-flex items-center gap-1 text-xs text-neutral-500 hover:text-neutral-800 transition-colors"
      >
        <ChevronLeft className="size-3.5" />
        Back to call queue
      </Link>

      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-2xl font-extrabold tracking-tight text-neutral-900">
              {lead.name ?? "Unnamed lead"}
            </h1>
            <PipelineStageBadge stage={lead.pipelineStage} legacyStage={lead.stage} />
            <LeadHealthBadge health={health} reason={healthReason} />
            <span
              title="Score: 0–100, from source quality, value, qualification, and health — see src/lib/lead-score.ts"
              className="inline-flex items-center rounded-md border border-[#E2DFD8] bg-[#F4F1EB] px-2 py-0.5 text-[10px] font-semibold text-neutral-700"
            >
              Score {score}
            </span>
            {lead.possibleDuplicateOf && (
              <Link
                href={`/dashboard/calls/${lead.possibleDuplicateOf.id}`}
                title={`Same phone/email as a lead received ${formatDistanceToNow(lead.possibleDuplicateOf.receivedAt, { addSuffix: true })} — flagged, not merged.`}
                className="inline-flex items-center rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 hover:bg-amber-100"
              >
                Possible duplicate of {lead.possibleDuplicateOf.name ?? "another lead"}
              </Link>
            )}
            {canEdit && (
              <EditLeadDialog
                leadId={lead.id}
                name={lead.name}
                email={lead.email}
                phone={lead.phone}
              />
            )}
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-neutral-600">
            {lead.phone && (
              <span className="flex items-center gap-1.5">
                <Phone className="size-3.5" />
                {canSeeRawPhone ? lead.phone : maskPhone(lead.phone)}
                {!canSeeRawPhone && (
                  <span className="text-[10px] text-neutral-400">
                    (use Call button to dial)
                  </span>
                )}
              </span>
            )}
            {lead.email && (
              <span className="flex items-center gap-1.5">
                <Mail className="size-3.5" /> {lead.email}
              </span>
            )}
            <span className="flex items-center gap-1.5">
              <Clock className="size-3.5" /> Received{" "}
              {formatDistanceToNow(lead.receivedAt, { addSuffix: true })}
            </span>
          </div>
        </div>

        {canManageAll && (
          <ReassignLeadForm
            leadId={lead.id}
            currentAssigneeId={lead.assignedToId}
            assignees={assignableMembers.map((m) => ({
              id: m.userId,
              name: m.user.name,
              title: m.title,
            }))}
          />
        )}
      </div>

      {canOperate ? (
        <div className="grid gap-6 lg:grid-cols-5">
          <div className="lg:col-span-3 space-y-6">
            <div className="rounded-2xl border border-[#E2DFD8] bg-white p-6 shadow-2xs">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-bold text-neutral-900">
                  Log a call
                </h3>
                <div className="w-40">
                  <CallLeadButton
                    leadId={lead.id}
                    hasPhone={Boolean(lead.phone)}
                  />
                </div>
              </div>
              <LogCallForm leadId={lead.id} stages={lead.pipeline?.stages ?? []} currentStageId={lead.stageId} />
            </div>

            <div className="rounded-2xl border border-[#E2DFD8] bg-white p-6 shadow-2xs space-y-4">
              <h3 className="text-base font-bold text-neutral-900">Activity</h3>
              <QuickNoteForm leadId={lead.id} />
              <ActivityTimeline
                callLogs={lead.callLogs}
                messages={lead.messages}
                notes={lead.notes}
                stageChanges={lead.stageChanges}
                meetings={lead.meetings}
                payments={payments}
              />
            </div>
          </div>

          <div className="lg:col-span-2 space-y-6">
            <LeadValueEstimateForm leadId={lead.id} />

            <QualificationForm
              leadId={lead.id}
              initial={{
                serviceInterest: lead.serviceInterest,
                budgetRange: lead.budgetRange,
                timeline: lead.timeline,
                decisionMaker: lead.decisionMaker,
                qualificationNote: lead.qualificationNote,
              }}
            />

            <AiScriptPanel leadId={lead.id} initialScript={lead.aiScript} />

            <MessageLeadPanel
              leadId={lead.id}
              hasPhone={Boolean(lead.phone)}
              hasEmail={Boolean(lead.email)}
              allowWhatsApp={allowWhatsApp}
              allowEmail={allowEmail}
              messages={lead.messages.map((m) => ({
                id: m.id,
                channel: m.channel,
                status: m.status,
                subject: m.subject,
                body: m.body,
                createdAt: m.createdAt,
                sentBy: { name: m.sentBy.name },
              }))}
            />

            <QuotationPanel leadId={lead.id} quotations={quotations} allowQuotation={allowQuotation} />

            <MeetingPanel leadId={lead.id} meetings={lead.meetings} allowMeeting={allowMeeting} />

            <PaymentPanel leadId={lead.id} payments={payments} allowPayment={allowPayment} />

            <LeadDetailsCard lead={lead} dataFields={dataFields} />
          </div>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-5">
          <div className="lg:col-span-3">
            <div className="rounded-2xl border border-[#E2DFD8] bg-white p-6 shadow-2xs space-y-4">
              <h3 className="text-base font-bold text-neutral-900">Activity</h3>
              {canEdit && <QuickNoteForm leadId={lead.id} />}
              <ActivityTimeline
                callLogs={lead.callLogs}
                messages={lead.messages}
                notes={lead.notes}
                stageChanges={lead.stageChanges}
                meetings={lead.meetings}
                payments={payments}
              />
            </div>
          </div>
          <div className="lg:col-span-2">
            <LeadDetailsCard lead={lead} dataFields={dataFields} />
          </div>
        </div>
      )}
    </div>
  )
}

function LeadDetailsCard({
  lead,
  dataFields,
}: {
  lead: {
    sourceName: string
    assignedTo: { name: string } | null
    campaign: { name: string } | null
    serviceInterest: string | null
    budgetRange: string | null
    timeline: string | null
    decisionMaker: boolean | null
  }
  dataFields: [string, unknown][]
}) {
  const isQualified = Boolean(lead.serviceInterest && lead.budgetRange && lead.timeline && lead.decisionMaker !== null)
  return (
    <div className="rounded-2xl border border-[#E2DFD8] bg-white p-6 shadow-2xs">
      <h3 className="text-base font-bold text-neutral-900 mb-3">
        Lead details
      </h3>
      <dl className="space-y-2 text-xs">
        <div className="flex justify-between">
          <dt className="text-neutral-500">Source</dt>
          <dd className="font-semibold text-neutral-900">{lead.sourceName}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-neutral-500">Assigned to</dt>
          <dd className="font-semibold text-neutral-900 flex items-center gap-1">
            <UserIcon className="size-3" />{" "}
            {lead.assignedTo?.name ?? "Unassigned"}
          </dd>
        </div>
        {lead.campaign && (
          <div className="flex justify-between">
            <dt className="text-neutral-500">Campaign</dt>
            <dd className="font-semibold text-neutral-900">{lead.campaign.name}</dd>
          </div>
        )}
        {isQualified && (
          <>
            <div className="flex justify-between">
              <dt className="text-neutral-500">Interest</dt>
              <dd className="font-semibold text-neutral-900">{lead.serviceInterest}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-neutral-500">Budget</dt>
              <dd className="font-semibold text-neutral-900">{lead.budgetRange}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-neutral-500">Timeline</dt>
              <dd className="font-semibold text-neutral-900">{lead.timeline}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-neutral-500">Decision maker</dt>
              <dd className="font-semibold text-neutral-900">{lead.decisionMaker ? "Yes" : "No"}</dd>
            </div>
          </>
        )}
        {dataFields.map(([key, value]) => (
          <div key={key} className="flex justify-between gap-3">
            <dt className="text-neutral-500 truncate">{key}</dt>
            <dd className="font-semibold text-neutral-900 text-right truncate">
              {String(value)}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
