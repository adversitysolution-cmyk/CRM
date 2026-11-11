import Link from "next/link"
import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { CheckCircle2, CircleAlert } from "lucide-react"
import { requireOrg } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { formatLimit, hasFeature, limitOf } from "@/lib/entitlements"
import { entitlementsOf } from "@/lib/plan-service"
import { formatInZone } from "@/lib/timezone"
import { Button } from "@/components/ui/button"
import { WhatsAppAccountControls } from "@/components/whatsapp/account-controls"
import { NumberReadiness } from "@/components/whatsapp/number-readiness"
import { readinessOf } from "@/lib/whatsapp/readiness-service"
import { CallFirstToggle } from "@/components/whatsapp/call-first-toggle"
import { TeamNumbers } from "@/components/whatsapp/team-numbers"
import { RolePicker } from "@/components/whatsapp/role-picker"
import { roleProblems, type NumberRole } from "@/lib/whatsapp/routing"
import { AddNumberForm } from "@/components/whatsapp/add-number-form"
import { env } from "@/lib/env"
import { StockAlertWhatsAppForm } from "@/components/whatsapp/stock-alert-whatsapp-form"
import { loadNumberHealth } from "@/lib/whatsapp/health-service"
import { HEALTH_LABEL, MARKETING_PER_PERSON_PER_WEEK } from "@/lib/whatsapp/number-health"
import { parseAlertWhatsApp } from "@/lib/stock-alert-whatsapp"
import type { TemplateContent } from "@/lib/whatsapp/templates"

export const metadata: Metadata = { title: "WhatsApp settings" }
export const dynamic = "force-dynamic"

const STATUS = {
  CONNECTED: { label: "Connected", style: "border-emerald-200 bg-emerald-50 text-emerald-700" },
  PAUSED: { label: "Paused", style: "border-amber-200 bg-amber-50 text-amber-800" },
  DISCONNECTED: { label: "Disconnected", style: "border-neutral-200 bg-neutral-50 text-neutral-600" },
  ERROR: { label: "Needs attention", style: "border-red-200 bg-red-50 text-red-700" },
} as const

const QUALITY: Record<string, string> = { GREEN: "text-emerald-700", YELLOW: "text-amber-700", RED: "text-red-700" }

export default async function WhatsAppSettingsPage() {
  const { organization, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") redirect("/dashboard")
  const entitlements = entitlementsOf(organization)
  const included = hasFeature(entitlements, "WHATSAPP")

  const [accounts, workers, senders, optIns, flagged] = await Promise.all([
    prisma.whatsAppAccount.findMany({ where: { organizationId: organization.id }, orderBy: { connectedAt: "asc" }, include: { assignedTo: { select: { name: true } } } }),
    prisma.membership.findMany({ where: { organizationId: organization.id, role: { in: ["TELECALLER", "MEMBER"] }, user: { active: true } }, orderBy: { createdAt: "asc" }, select: { userId: true, title: true, callNumber: true, user: { select: { name: true } } } }),
    prisma.whatsAppMessage.findMany({ where: { organizationId: organization.id, direction: "OUTBOUND", sentById: { not: null } }, distinct: ["sentById"], select: { sentById: true } }),
    prisma.whatsAppContact.count({ where: { organizationId: organization.id, optInAt: { not: null } } }),
    prisma.whatsAppContact.count({ where: { organizationId: organization.id, notOnWhatsAppAt: { not: null } } }),
  ])
  const alertConfig = parseAlertWhatsApp(organization.stockAlertWhatsApp)
  const alertTemplates = accounts[0]
    ? (await prisma.whatsAppTemplate.findMany({ where: { organizationId: organization.id, account: { wabaId: accounts[0].wabaId }, status: "APPROVED" }, orderBy: [{ name: "asc" }, { language: "asc" }] })).flatMap((row) => {
        const content = row.content as unknown as TemplateContent
        if (content.unsupported) return []
        return [{ id: row.id, name: row.name, language: row.language, category: row.category, body: content.body ?? "", variables: (content.variables ?? []).map((variable) => ({ index: variable.index, label: variable.label, example: variable.example, source: variable.source })) }]
      })
    : []
  const healths = new Map((await Promise.all(accounts.filter((account) => account.status !== "DISCONNECTED").map(async (account) => [account.id, await loadNumberHealth(organization.id, account.id)] as const))).filter((entry): entry is readonly [string, NonNullable<Awaited<ReturnType<typeof loadNumberHealth>>>] => entry[1] !== null))
  const numberLimit = limitOf(entitlements, "waNumbers")
  const usedNumbers = accounts.filter((a) => a.status !== "DISCONNECTED").length
  const canAddNumber = numberLimit === null || usedNumbers < numberLimit
  const usedText = `${usedNumbers} of ${formatLimit(numberLimit)} numbers used.`
  const webhookUrl = `${env.APP_URL.replace(/\/$/, "")}/api/whatsapp/webhook`
  const agentLimit = limitOf(entitlements, "waAgents")

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground">WhatsApp settings</h1>
          <p className="mt-1 max-w-2xl text-xs text-neutral-600 sm:text-sm">The number your team chats from, and who may use it.</p>
        </div>
        <Button asChild variant="outline" className="h-10 rounded-xl border-[#C7D1EE] bg-white px-4 text-xs font-semibold"><Link href="/dashboard/whatsapp">Conversations</Link></Button>
      </div>

      {!included && <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">WhatsApp chat is not part of your plan ({entitlements.planName}). Ask LeadHub to add it.</p>}

      <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5">
        <h2 className="text-sm font-bold text-foreground">Your number</h2>
        {accounts.length === 0 ? (
          <div className="mt-3 space-y-3">
            <p className="text-xs text-neutral-600">No WhatsApp number is connected yet. Register a number in Meta&apos;s WhatsApp Manager, then add it here.</p>
            {included ? <AddNumberForm webhookUrl={webhookUrl} usedText={usedText} canAdd={canAddNumber} startOpen /> : <p className="text-[11px] text-neutral-500">WhatsApp is not part of your plan.</p>}
          </div>
        ) : (
          <ul className="mt-3 divide-y divide-[#EEF2FB]">
            {roleProblems(accounts.map((row) => ({ role: row.role as NumberRole, status: row.status, checkOk: row.checkOk, assignedToId: row.assignedToId }))).map((problem) => <li key={problem} className="py-3"><p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">{problem}</p></li>)}
            {accounts.map((account) => {
              const status = STATUS[account.status]
              return (
                <li key={account.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-base font-bold text-foreground">{account.displayPhone}</p>
                      <span className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${status.style}`}>{status.label}</span>
                      {account.isTest && <span className="rounded-md border border-violet-200 bg-violet-50 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700">Test number</span>}
                    </div>
                    <p className="mt-1 text-xs text-neutral-600">
                      {account.verifiedName ?? "No display name"} · quality <span className={`font-semibold ${QUALITY[account.qualityRating ?? ""] ?? "text-neutral-700"}`}>{account.qualityRating ?? "not reported yet"}</span> · daily limit {account.messagingTier ?? "not reported yet"}
                    </p>
                    <p className="mt-0.5 text-[11px] text-neutral-400">{account.lastWebhookAt ? `Last heard from WhatsApp ${formatInZone(account.lastWebhookAt, organization.timezone)}` : "Nothing received from WhatsApp yet"}</p>
                    {accounts.length > 1 && <RolePicker accountId={account.id} assignedName={account.assignedTo?.name ?? null} role={account.role as NumberRole} pointToSupport={account.pointToSupport} otherNumbers hasSpare={accounts.some((other) => other.id !== account.id && other.role === "BACKUP" && other.status === "CONNECTED")} troubled={account.status !== "CONNECTED" || account.checkOk === false || healths.get(account.id)?.level === "protect"} />}
                    {!account.isTest && <NumberReadiness readiness={readinessOf(account)} checkedText={account.checkedAt ? `Checked ${formatInZone(account.checkedAt, organization.timezone)}` : "Never checked"} />}
                  </div>
                  <WhatsAppAccountControls accountId={account.id} status={account.status} canUpdateToken={!account.isTest} />
                </li>
              )
            })}
          </ul>
        )}
        {accounts.length > 0 && included && <div className="mt-4 border-t border-[#EEF2FB] pt-4"><AddNumberForm webhookUrl={webhookUrl} usedText={usedText} canAdd={canAddNumber} /></div>}
      </section>

      {accounts.length > 0 && workers.length > 0 && included && (
        <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5">
          <h2 className="text-sm font-bold text-foreground">Numbers for your team</h2>
          <p className="mt-1 text-xs text-neutral-600">Give a telecaller their own WhatsApp number and say which SIM they call from. Their chats go out from their number, and a customer who writes to it is handed to them. Anyone without one uses the shared support number.</p>
          <TeamNumbers
            rows={workers.map((worker) => ({ userId: worker.userId, name: worker.user.name ?? "Team member", title: worker.title, accountId: accounts.find((account) => account.assignedToId === worker.userId)?.id ?? null, callNumber: worker.callNumber }))}
            options={accounts.filter((account) => account.status !== "DISCONNECTED").map((account) => ({ id: account.id, label: account.displayPhone, takenBy: account.assignedTo?.name ?? null }))}
          />
        </section>
      )}

      {accounts.length > 0 && included && (
        <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5">
          <h2 className="text-sm font-bold text-foreground">Call before WhatsApp</h2>
          <p className="mt-1 text-xs text-neutral-600">Calling first keeps WhatsApp for people who are interested, which also keeps your number healthy. Calls that were not answered do not count.</p>
          <CallFirstToggle initial={organization.callBeforeWhatsApp} />
        </section>
      )}

      {accounts.filter((account) => healths.has(account.id)).map((account) => { const health = healths.get(account.id)!; return (
        <section key={account.id} className={`rounded-2xl border p-5 ${health.level === "protect" ? "border-red-200 bg-red-50/50" : health.level === "watch" ? "border-amber-200 bg-amber-50/50" : "border-[#DCE3F5] bg-white"}`}>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-bold text-foreground">Number health{accounts.length > 1 ? `: ${account.displayPhone}` : ""}</h2>
            <span className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${health.level === "protect" ? "border-red-200 bg-red-50 text-red-700" : health.level === "watch" ? "border-amber-200 bg-amber-50 text-amber-800" : "border-emerald-200 bg-emerald-50 text-emerald-700"}`}>{HEALTH_LABEL[health.level]}</span>
          </div>
          <p className="mt-1 text-xs text-neutral-600">
            {health.level === "protect"
              ? "Offers and other marketing messages are on hold, automatically, so your number is not restricted. Replies and service messages still go. They resume by themselves when the numbers below recover."
              : health.level === "watch"
                ? "Nothing is blocked, but go gently: send fewer offers, and only to people who asked for them."
                : "Your number is in good shape. Meta lowers the daily limit of numbers that people block or report, so LeadHub watches for it and slows down before that happens."}
          </p>
          {health.reasons.length > 0 && <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-neutral-800">{health.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>}
          {health.advice.length > 0 && <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-neutral-700">{health.advice.map((line) => <li key={line}>{line}</li>)}</ul>}
          <dl className="mt-4 grid gap-3 text-xs sm:grid-cols-4">
            {[
              ["Quality (Meta)", health.quality ?? "Not reported yet"],
              ["Asked to stop, 7 days", `${health.optOuts7d} (30 days: ${health.optOuts30d})`],
              ["Offers sent, 7 days", String(health.marketingSent7d)],
              ["Not delivered, 7 days", `${health.failed7d} of ${health.sent7d}`],
            ].map(([label, value]) => <div key={label}><dt className="text-neutral-500">{label}</dt><dd className="mt-0.5 font-semibold text-foreground">{value}</dd></div>)}
          </dl>
          <p className="mt-4 text-[11px] text-neutral-500">When someone replies STOP, they get one confirmation and no more offers or automatic messages. START turns them back on. One person is sent at most {MARKETING_PER_PERSON_PER_WEEK} offers in a week, however many journeys or campaigns they are in.{health.lastEvent && health.lastEventAt ? ` Last note from Meta: ${health.lastEvent.toLowerCase()} on ${formatInZone(health.lastEventAt, organization.timezone)}.` : ""}</p>
        </section>
      ); })}

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Numbers", value: `${accounts.filter((a) => a.status !== "DISCONNECTED").length} of ${formatLimit(numberLimit)}`, note: "your plan allows" },
          { label: "People chatting", value: `${senders.length} of ${formatLimit(agentLimit)}`, note: "who have sent a message" },
          { label: "Agreed to WhatsApp", value: String(optIns), note: "people who ticked the box on a form" },
          { label: "Not on WhatsApp", value: String(flagged), note: "numbers we could not reach" },
        ].map((card) => (
          <div key={card.label} className="rounded-2xl border border-[#DCE3F5] bg-white p-4">
            <p className="text-2xl font-extrabold text-foreground">{card.value}</p>
            <p className="mt-0.5 text-xs font-semibold text-neutral-700">{card.label}</p>
            <p className="text-[11px] text-neutral-500">{card.note}</p>
          </div>
        ))}
      </section>

      {included && accounts.length > 0 && (
        <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5">
          <h2 className="text-sm font-bold text-foreground">Messages about products people asked for</h2>
          <p className="mb-4 mt-1 text-xs text-neutral-600">Tell people on WhatsApp when something they asked about is back or cheaper. Only people who agreed to WhatsApp messages (or wrote to you first) are messaged. If WhatsApp cannot reach someone, they get the email instead.</p>
          {alertTemplates.length === 0
            ? <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900">You have no approved templates yet. Create one under Templates (a utility template, like “Hi {"{{1}}"}, {"{{2}}"} is back in stock”) and wait for Meta to approve it.</p>
            : <StockAlertWhatsAppForm templates={alertTemplates} initial={{ restock: alertConfig.restock ? { templateId: alertConfig.restock.templateId, values: alertConfig.restock.values ?? {} } : null, priceDrop: alertConfig.priceDrop ? { templateId: alertConfig.priceDrop.templateId, values: alertConfig.priceDrop.values ?? {} } : null }} />}
        </section>
      )}

      <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5">
        <h2 className="text-sm font-bold text-foreground">How it works for your team</h2>
        <ul className="mt-3 space-y-2 text-xs text-neutral-700">
          {[
            "Telecallers and business developers chat from the lead they are working, in the WhatsApp tab. There is no separate inbox for them.",
            "A normal message can be sent for 24 hours after the customer last wrote. After that, only an approved template can start the chat again.",
            "WhatsApp chat shows only for leads in a pipeline stage that has WhatsApp switched on. You set that on the pipeline page.",
            "A person who writes to your number first becomes a lead and waits in your Leads list until you add them to a pipeline.",
            "If a number turns out not to be on WhatsApp, you get a notification and the lead is skipped for WhatsApp from then on.",
          ].map((line) => (
            <li key={line} className="flex gap-2">{line.includes("not on WhatsApp") ? <CircleAlert className="mt-0.5 size-3.5 shrink-0 text-neutral-400" /> : <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-emerald-600" />}<span>{line}</span></li>
          ))}
        </ul>
      </section>
    </div>
  )
}
