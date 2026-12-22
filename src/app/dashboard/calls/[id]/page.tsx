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
import { prisma } from "@/lib/db"
import { getLeadInterests, listLeadSales, listProductsForPicker } from "@/lib/queries/interests"
import { isWaiting } from "@/lib/interest"
import { formatINR } from "@/lib/currency"
import { formatInZone as formatSince } from "@/lib/timezone"
import { InterestCard } from "@/components/calls/interest-card"
import { OffersCard } from "@/components/calls/offers-card"
import { displayCustomValue } from "@/lib/custom-fields"
import { listCustomFields } from "@/lib/queries/custom-fields"
import { getLeadCallDetail, getAssignableMembersForOrg } from "@/lib/queries/calls"
import { stageAllows } from "@/lib/stage"
import { entitlementsOf } from "@/lib/plan-service"
import { loadLeadChat } from "@/lib/whatsapp/lead-chat"
import { memberStageIds, telecallerStageIds } from "@/lib/stage-access"
import { PipelineStageBadge } from "@/components/calls/pipeline-stage-badge"
import { LogCallForm } from "@/components/calls/log-call-form"
import { AiScriptPanel } from "@/components/calls/ai-script-panel"
import { ReassignLeadForm } from "@/components/calls/reassign-lead-form"
import { CallLeadButton } from "@/components/calls/call-lead-button"
import { GiveScratchCard } from "@/components/calls/give-scratch-card"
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
import { maskContactValue, maskEmail, maskPhone } from "@/lib/mask"
import { formatDistanceToNow } from "date-fns"
import { checkPhone, countryForTimeZone } from "@/lib/phone"
import { WhatsAppConsentControl } from "@/components/calls/whatsapp-consent-control"
import { describeConsent, lifecycleOf, LIFECYCLE_HINT, LIFECYCLE_LABEL } from "@/lib/lifecycle"
import { formatWait } from "@/lib/lead-reply"
import { formatClock } from "@/lib/business-hours"
import { AutomationCard } from "@/components/calls/automation-card"
import { BarrierCard } from "@/components/calls/barrier-card"
import { loadLivePlans } from "@/lib/journeys/plan-routing"
import { dayOfPlan, planSchedule } from "@/lib/journeys/plan-schedule"
import { nodeTypeDef, parseStoredGraph } from "@/lib/journeys/graph"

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
  const lifecycle = lifecycleOf({
    stageId: lead.stageId,
    isWonStage: lead.pipelineStage?.isWonStage ?? false,
    isLostStage: lead.pipelineStage?.isLostStage ?? false,
    lastContactedAt: lead.lastContactedAt,
    dormant: !!lead.dormantAt,
    nurturing: lead.journeyEnrollments.some((row) => row.journey.planPurpose === "NURTURE" && row.status !== "ON_HOLD"),
  })
  // What this person has agreed to on each channel. Email and WhatsApp are separate: a yes to one is not a yes to the other.
  const phoneCheck = lead.phone ? checkPhone(lead.phone, countryForTimeZone(organization.timezone)) : null
  const [emailConsent, waContact] = await Promise.all([
    lead.email ? prisma.emailConsent.findUnique({ where: { organizationId_emailNormalized: { organizationId: organization.id, emailNormalized: lead.email.toLowerCase() } }, select: { status: true, confirmedAt: true } }) : Promise.resolve(null),
    phoneCheck?.ok ? prisma.whatsAppContact.findUnique({ where: { organizationId_phone: { organizationId: organization.id, phone: phoneCheck.e164 } }, select: { optInAt: true, optInSource: true, optOutAt: true, notOnWhatsAppAt: true, blockedAt: true, lastInboundAt: true } }) : Promise.resolve(null),
  ])
  const consentRows = describeConsent({
    email: lead.email,
    emailStatus: emailConsent?.status ?? null,
    emailConfirmedAt: emailConsent?.confirmedAt ?? null,
    phone: lead.phone,
    contact: waContact,
    now: new Date(),
    dateLabel: (date) => formatSince(date, organization.timezone).split(",").slice(0, 2).join(","),
  })
  const consentCard = consentRows.length ? (
    <div className="rounded-2xl border border-[#DCE3F5] bg-white p-6 shadow-2xs">
      <h3 className="mb-3 text-base font-bold text-foreground">Permission to contact</h3>
      <ul className="space-y-2.5 text-xs">
        {consentRows.map((row) => (
          <li key={row.channel} className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-semibold text-foreground">{row.channel}</p>
              <p className="text-neutral-500">{row.text}</p>
            </div>
            <span className={`shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-semibold ${row.status === "yes" ? "border-emerald-200 bg-emerald-50 text-emerald-700" : row.status === "no" ? "border-red-200 bg-red-50 text-red-700" : "border-neutral-200 bg-neutral-50 text-neutral-600"}`}>
              {row.status === "yes" ? "Allowed" : row.status === "no" ? "Not allowed" : "Not given"}
            </span>
          </li>
        ))}
      </ul>
      {phoneCheck?.ok && !waContact?.blockedAt && !waContact?.notOnWhatsAppAt ? <WhatsAppConsentControl leadId={lead.id} optedOut={!!waContact?.optOutAt} canRestore={canManageAll} /> : null}
    </div>
  ) : null
  const livePlans = lead.journeyEnrollments.some((row) => row.journey.isPlan) || canManageAll || isOwnLead ? await loadLivePlans(organization.id) : []
  const automationRows = lead.journeyEnrollments.map((row) => {
    let plan: { day: number; days: number; nextText: string } | undefined
    if (row.journey.isPlan) {
      const graph = parseStoredGraph(row.version.graph)
      const node = graph.nodes.find((item) => item.id === row.currentNodeId)
      const label = node ? (nodeTypeDef(node.type)?.label ?? "the next step") : "the next step"
      const when = row.status === "ON_HOLD" ? "once you resume" : row.nextRunAt ? `on ${formatSince(row.nextRunAt, organization.timezone).split(",").slice(0, 2).join(",")}` : "soon"
      const nextText = !node || node.type.startsWith("trigger.") ? "The first step runs shortly." : node.type === "rule.wait" ? `Waiting until ${when.replace(/^on /, "")}, then the next step.` : `Next: ${label.toLowerCase()} ${when}.`
      plan = { day: dayOfPlan(row.enrolledAt, new Date()), days: planSchedule(graph).days, nextText }
    }
    return { id: row.id, journeyId: row.journeyId, journeyName: row.journey.name, status: row.status as "ACTIVE" | "WAITING" | "ON_HOLD", heldAt: row.heldAt?.toISOString() ?? null, heldReason: row.heldReason, plan }
  })
  const automationCard = automationRows.length || livePlans.length ? (
    <AutomationCard leadId={lead.id} rows={automationRows} plans={livePlans.map((plan) => ({ id: plan.id, name: plan.name }))} />
  ) : null
  const linksCard = lead.trackedLinks.length ? (
    <div className="rounded-2xl border border-[#DCE3F5] bg-white p-6 shadow-2xs">
      <h3 className="mb-3 text-base font-bold text-foreground">Sent to this person</h3>
      <ul className="space-y-2.5 text-xs">
        {lead.trackedLinks.map((link) => (
          <li key={link.id} className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate font-semibold text-foreground">{link.product?.name ?? link.file?.title ?? "Link"}</p>
              <p className="text-neutral-500">{link.kind === "FILE" ? "File" : "Product page"} · sent {formatDistanceToNow(link.createdAt, { addSuffix: true })}</p>
            </div>
            <span className={`shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-semibold ${link.clickCount > 0 ? "border-sky-200 bg-sky-50 text-sky-700" : "border-neutral-200 bg-neutral-50 text-neutral-600"}`}>
              {link.clickCount > 0 ? `Opened ${link.clickCount}×${link.lastClickedAt ? `, ${formatDistanceToNow(link.lastClickedAt, { addSuffix: true })}` : ""}` : "Not opened yet"}
            </span>
          </li>
        ))}
      </ul>
    </div>
  ) : null
  const waitingBanner = lead.awaitingReplySince ? (
    <div className={`flex items-start gap-3 rounded-2xl border px-5 py-4 ${lead.replyDueAt && lead.replyDueAt < new Date() ? "border-red-200 bg-red-50" : lead.arrivedWhileClosed ? "border-amber-200 bg-amber-50" : "border-blue-200 bg-blue-50"}`}>
      <div className="min-w-0">
        <p className="text-sm font-bold text-foreground">
          {lead.arrivedWhileClosed ? "Wrote overnight and is waiting for a reply" : "Wrote and is waiting for a reply"}
        </p>
        <p className="mt-0.5 text-xs text-neutral-700">
          Waiting {formatWait(Date.now() - lead.awaitingReplySince.getTime())}
          {lead.replyDueAt ? (lead.replyDueAt < new Date() ? ". The reply is overdue." : `. Reply by ${formatClock(lead.replyDueAt, organization.timezone)}.`) : "."} Reply on WhatsApp, send an email or log a call and this notice clears.
        </p>
      </div>
    </div>
  ) : null
  const assignableMembers = canManageAll
    ? await getAssignableMembersForOrg(organization.id, ["TELECALLER", "MEMBER"])
    : []
  // The company's own extra details, in the order they were set up. Archived ones still show what was recorded.
  const customValues = lead.customValues as Record<string, unknown>
  const customFields = (await listCustomFields(organization.id, "LEAD", { includeArchived: true }))
    .map((field): [string, string] => [field.label, displayCustomValue(field, customValues[field.key])])
    .filter(([, value]) => value)
  // The products this customer asked about. Anyone who can see the lead sees them; owners and admins can change them.
  const leadInterestProductIds = (await prisma.leadInterest.findMany({ where: { organizationId: organization.id, leadId: lead.id }, select: { productId: true } })).map((row) => row.productId)
  const [interests, pickerProducts, leadSales, offerChoices, offerCodes] = await Promise.all([
    getLeadInterests(organization.id, lead.id),
    canManageAll ? listProductsForPicker(organization.id, { alsoInclude: leadInterestProductIds }) : Promise.resolve([]),
    canManageAll ? listLeadSales(organization.id, lead.id) : Promise.resolve([]),
    canManageAll ? prisma.offer.findMany({ where: { organizationId: organization.id, status: "ACTIVE", codeType: "PERSONAL" }, orderBy: { createdAt: "desc" }, select: { id: true, name: true, benefit: true } }) : Promise.resolve([]),
    canManageAll ? prisma.offerCode.findMany({ where: { organizationId: organization.id, leadId: lead.id }, orderBy: { createdAt: "desc" }, take: 20, include: { offer: { select: { name: true } } } }) : Promise.resolve([]),
  ])
  const spent = leadSales.reduce((sum, sale) => sum + (sale.unitPrice === null ? 0 : sale.quantity * Number(sale.unitPrice)), 0)
  const purchasesCard = leadSales.length ? (
    <div className="rounded-2xl border border-[#DCE3F5] bg-white p-6 shadow-2xs">
      <div className="mb-3 flex items-baseline justify-between">
        <h3 className="text-base font-bold text-foreground">Purchases</h3>
        <p className="text-xs font-semibold text-emerald-700">{formatINR(spent, { maximumFractionDigits: 0 })} spent</p>
      </div>
      <ul className="space-y-2.5 text-xs">
        {leadSales.map((sale) => (
          <li key={sale.id} className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-semibold text-foreground">{sale.productName}{sale.variantLabel ? ` (${sale.variantLabel})` : ""}{sale.quantity > 1 ? ` × ${sale.quantity}` : ""}</p>
              <p className="text-neutral-500">{formatSince(sale.createdAt, organization.timezone).split(",").slice(0, 2).join(",")}</p>
            </div>
            <p className="shrink-0 font-semibold tabular-nums text-foreground">{sale.unitPrice === null ? "No price" : formatINR(sale.quantity * Number(sale.unitPrice), { maximumFractionDigits: 0 })}</p>
          </li>
        ))}
      </ul>
    </div>
  ) : null
  const offersCard = canManageAll ? (
    <OffersCard
      leadId={lead.id}
      hasEmail={!!lead.email}
      offers={offerChoices}
      codes={offerCodes.map((code) => ({ id: code.id, code: code.code, offerName: code.offer.name, status: code.status, whenLabel: formatSince(code.createdAt, organization.timezone).split(",").slice(0, 2).join(",") }))}
    />
  ) : null
  const interestCard = (
    <InterestCard
      leadId={lead.id}
      leadName={lead.name ?? lead.email ?? lead.phone ?? "Customer"}
      canEdit={canManageAll}
      showProductLinks={canManageAll}
      products={pickerProducts}
      choices={interests.map((item) => ({ productId: item.productId, variantIds: item.variantIds }))}
      items={interests.map((item) => ({
        productId: item.productId,
        name: item.product.name,
        versions: item.product.variants.filter((variant) => item.variantIds.includes(variant.id)).map((variant) => variant.label || "Standard"),
        waiting: isWaiting(item.variantIds, item.product.variants.map((variant) => ({ id: variant.id, stock: variant.stockOnHand }))),
        since: formatSince(item.createdAt, organization.timezone).split(",").slice(0, 2).join(","),
        wantedVariantIds: item.variantIds,
        saleVersions: item.product.variants.map((variant) => ({ id: variant.id, label: variant.label, stock: variant.stockOnHand, price: variant.price === null ? null : Number(variant.price), cost: variant.costPrice === null ? null : Number(variant.costPrice) })),
      }))}
    />
  )
  // Workers see answers to the form, but any email or phone typed into them is hidden like the lead's own.
  const dataFields = Object.entries(
    lead.data as Record<string, unknown>,
  )
    .filter(([, v]) => typeof v === "string" || typeof v === "number")
    .map(([key, v]): [string, unknown] => [key, canManageAll ? v : maskContactValue(v)])
  const allowWhatsApp = stageAllows(lead.pipelineStage, "WHATSAPP", entitlementsOf(organization))
  const whatsappChat = allowWhatsApp ? await loadLeadChat({ organization, entitlements: entitlementsOf(organization), lead }).then(({ e164: _e, accountId: _a, ...payload }) => { void _e; void _a; return payload }) : null
  const allowEmail = stageAllows(lead.pipelineStage, "EMAIL", entitlementsOf(organization))
  const allowQuotation = stageAllows(lead.pipelineStage, "QUOTATION", entitlementsOf(organization))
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
  // A telecaller sees the stages the pipeline gives to telecallers plus the next hand-off; a business developer sees only their own team's stages.
  const pipelineStages = lead.pipeline?.stages ?? []
  const memberTeamIds = membership.role === "MEMBER"
    ? (await prisma.teamMembership.findMany({ where: { membershipId: membership.id }, select: { teamId: true } })).map((row) => row.teamId)
    : []
  const telecallerAllowed = membership.role === "TELECALLER"
    ? telecallerStageIds(pipelineStages, lead.stageId)
    : membership.role === "MEMBER"
      ? memberStageIds(pipelineStages, memberTeamIds, lead.stageId)
      : null
  const callStages = telecallerAllowed ? pipelineStages.filter((stage) => telecallerAllowed.has(stage.id)) : pipelineStages
  const allowMeeting = stageAllows(lead.pipelineStage, "MEETING", entitlementsOf(organization))
  // Booking links come from the sender's own meeting types; owners and admins can use any active one.
  // Only people who may host meetings (turned on in My team) schedule them from a lead.
  const canSchedule = membership.canHostMeetings || canManageAll
  const meetingTypes = canSchedule
    ? await prisma.meetingType.findMany({
        where: { organizationId: organization.id, isActive: true, ...(canManageAll ? {} : { hostId: user.id }) },
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      })
    : []
  const allowPayment = stageAllows(lead.pipelineStage, "PAYMENT", entitlementsOf(organization))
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
            <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
              {lead.name ?? "Unnamed lead"}
            </h1>
            <PipelineStageBadge stage={lead.pipelineStage} legacyStage={lead.stage} />
            <LeadHealthBadge health={health} reason={healthReason} />
            {/* The stage badge already says "New" or where an open lead is; the lifecycle adds something only when it differs. */}
            {(lifecycle === "customer" || lifecycle === "waiting" || lifecycle === "lost" || lifecycle === "inactive" || lifecycle === "nurturing") && (
              <span title={LIFECYCLE_HINT[lifecycle]} className="inline-flex items-center rounded-md border border-[#DCE3F5] bg-white px-2 py-0.5 text-[10px] font-semibold text-neutral-700">
                {LIFECYCLE_LABEL[lifecycle]}
              </span>
            )}
            <span
              title="Score: 0–100, from source quality, value, qualification, and health — see src/lib/lead-score.ts"
              className="inline-flex items-center rounded-md border border-[#DCE3F5] bg-[#ECF1FF] px-2 py-0.5 text-[10px] font-semibold text-neutral-700"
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
                // Workers never receive the real values, only a masked hint of what is on file.
                email={canSeeRawPhone ? lead.email : null}
                phone={canSeeRawPhone ? lead.phone : null}
                masked={!canSeeRawPhone}
                emailHint={!canSeeRawPhone && lead.email ? maskEmail(lead.email) : null}
                phoneHint={!canSeeRawPhone && lead.phone ? maskPhone(lead.phone) : null}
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
                <Mail className="size-3.5" /> {canSeeRawPhone ? lead.email : maskEmail(lead.email)}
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

      {waitingBanner}

      {canOperate ? (
        <div className="grid gap-6 lg:grid-cols-5">
          <div className="lg:col-span-3 space-y-6">
            <div id="log-call" className="scroll-mt-4 rounded-2xl border border-[#DCE3F5] bg-white p-6 shadow-2xs">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-bold text-foreground">
                  Log a call
                </h3>
                <div className="w-48">
                  <CallLeadButton
                    leadId={lead.id}
                    hasPhone={Boolean(lead.phone)}
                    simNumber={isWorker ? (membership.callNumber ?? "") : undefined}
                  />
                </div>
              </div>
              <LogCallForm leadId={lead.id} stages={callStages} currentStageId={lead.stageId} />
            </div>

            {lead.phone && <GiveScratchCard leadId={lead.id} customerName={lead.name ?? "there"} companyName={organization.name} />}

            <div className="rounded-2xl border border-[#DCE3F5] bg-white p-6 shadow-2xs space-y-4">
              <h3 className="text-base font-bold text-foreground">Activity</h3>
              <QuickNoteForm leadId={lead.id} />
              <ActivityTimeline
                callLogs={lead.callLogs}
                messages={lead.messages}
                notes={lead.notes}
                stageChanges={lead.stageChanges}
                meetings={lead.meetings}
                payments={payments}
                events={lead.events}
                whatsapp={lead.whatsappMessages}
                meetingHostId={membership.canHostMeetings ? user.id : undefined}
                timezone={organization.timezone}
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
              whatsappChat={whatsappChat}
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

            {canSchedule && <MeetingPanel leadId={lead.id} meetings={lead.meetings} allowMeeting={allowMeeting} timezone={organization.timezone} meetingTypes={meetingTypes} leadEmail={canSeeRawPhone ? lead.email : lead.email ? maskEmail(lead.email) : null} />}

            <PaymentPanel leadId={lead.id} payments={payments} allowPayment={allowPayment} />

            {lead.pipelineStage?.isWonStage ? null : <BarrierCard leadId={lead.id} current={lead.barrier} />}
            {automationCard}
            {linksCard}
            {consentCard}
            {interestCard}
            {purchasesCard}
            {offersCard}
            <LeadDetailsCard lead={lead} dataFields={dataFields} customFields={customFields} />
          </div>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-5">
          <div className="lg:col-span-3">
            <div className="rounded-2xl border border-[#DCE3F5] bg-white p-6 shadow-2xs space-y-4">
              <h3 className="text-base font-bold text-foreground">Activity</h3>
              {canEdit && <QuickNoteForm leadId={lead.id} />}
              <ActivityTimeline
                callLogs={lead.callLogs}
                messages={lead.messages}
                notes={lead.notes}
                stageChanges={lead.stageChanges}
                meetings={lead.meetings}
                payments={payments}
                events={lead.events}
                whatsapp={lead.whatsappMessages}
                meetingHostId={membership.canHostMeetings ? user.id : undefined}
                timezone={organization.timezone}
              />
            </div>
          </div>
          <div className="space-y-6 lg:col-span-2">
            {/* Owners and admins cannot schedule by hand, but can send the lead a booking link. */}
            {canSchedule && (
              <MeetingPanel leadId={lead.id} meetings={lead.meetings} allowMeeting={allowMeeting} timezone={organization.timezone} meetingTypes={meetingTypes} leadEmail={canSeeRawPhone ? lead.email : lead.email ? maskEmail(lead.email) : null} />
            )}
            {lead.pipelineStage?.isWonStage ? null : <BarrierCard leadId={lead.id} current={lead.barrier} />}
            {automationCard}
            {linksCard}
            {consentCard}
            {interestCard}
            {purchasesCard}
            {offersCard}
            <LeadDetailsCard lead={lead} dataFields={dataFields} customFields={customFields} />
          </div>
        </div>
      )}
    </div>
  )
}

function LeadDetailsCard({
  lead,
  dataFields,
  customFields,
}: {
  lead: {
    sourceName: string
    assignedTo: { name: string } | null
    serviceInterest: string | null
    budgetRange: string | null
    timeline: string | null
    decisionMaker: boolean | null
  }
  dataFields: [string, unknown][]
  customFields: [string, string][]
}) {
  const isQualified = Boolean(lead.serviceInterest && lead.budgetRange && lead.timeline && lead.decisionMaker !== null)
  return (
    <div className="rounded-2xl border border-[#DCE3F5] bg-white p-6 shadow-2xs">
      <h3 className="text-base font-bold text-foreground mb-3">
        Lead details
      </h3>
      <dl className="space-y-2 text-xs">
        <div className="flex justify-between">
          <dt className="text-neutral-500">Source</dt>
          <dd className="font-semibold text-foreground">{lead.sourceName}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-neutral-500">Assigned to</dt>
          <dd className="font-semibold text-foreground flex items-center gap-1">
            <UserIcon className="size-3" />{" "}
            {lead.assignedTo?.name ?? "Unassigned"}
          </dd>
        </div>
        {isQualified && (
          <>
            <div className="flex justify-between">
              <dt className="text-neutral-500">Interest</dt>
              <dd className="font-semibold text-foreground">{lead.serviceInterest}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-neutral-500">Budget</dt>
              <dd className="font-semibold text-foreground">{lead.budgetRange}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-neutral-500">Timeline</dt>
              <dd className="font-semibold text-foreground">{lead.timeline}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-neutral-500">Decision maker</dt>
              <dd className="font-semibold text-foreground">{lead.decisionMaker ? "Yes" : "No"}</dd>
            </div>
          </>
        )}
        {customFields.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-3">
            <dt className="text-neutral-500 truncate">{label}</dt>
            <dd className="font-semibold text-foreground text-right truncate">{value}</dd>
          </div>
        ))}
        {dataFields.map(([key, value]) => (
          <div key={key} className="flex justify-between gap-3">
            <dt className="text-neutral-500 truncate">{key}</dt>
            <dd className="font-semibold text-foreground text-right truncate">
              {String(value)}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
