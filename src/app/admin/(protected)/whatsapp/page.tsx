import type { Metadata } from "next"
import { CheckCircle2, CircleAlert } from "lucide-react"
import { prisma } from "@/lib/db"
import { env } from "@/lib/env"
import { checkEnvironment } from "@/lib/whatsapp/account"
import { WhatsAppDiagnostics } from "@/components/admin/whatsapp-diagnostics"
import { WhatsAppRates } from "@/components/admin/whatsapp-rates"

export const metadata: Metadata = { title: "WhatsApp" }
export const dynamic = "force-dynamic"

const ago = (date: Date) => date.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", second: "2-digit" })

export default async function AdminWhatsAppPage() {
  const checks = checkEnvironment()
  const webhookUrl = `${env.APP_URL.replace(/\/$/, "")}/api/whatsapp/webhook`
  const [organizations, linked, events, messages, rates] = await Promise.all([
    prisma.organization.findMany({ orderBy: { createdAt: "desc" }, take: 100, select: { id: true, name: true } }),
    env.WHATSAPP_PHONE_NUMBER_ID ? prisma.whatsAppAccount.findUnique({ where: { phoneNumberId: env.WHATSAPP_PHONE_NUMBER_ID }, include: { organization: { select: { id: true, name: true } } } }) : null,
    prisma.whatsAppWebhookEvent.findMany({ orderBy: { receivedAt: "desc" }, take: 15, select: { id: true, receivedAt: true, field: true, signatureValid: true, processedAt: true, error: true } }),
    prisma.whatsAppMessage.findMany({ orderBy: { createdAt: "desc" }, take: 15, select: { id: true, createdAt: true, direction: true, kind: true, contactPhone: true, body: true, templateName: true, status: true, errorMessage: true, pricingCategory: true, organization: { select: { name: true } } } }),
    prisma.whatsAppRate.findMany({ where: { country: "IN" } }),
  ])
  const missing = checks.filter((check) => !check.present)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">WhatsApp</h1>
        <p className="mt-1 max-w-2xl text-xs text-neutral-600 sm:text-sm">Set-up checks and a test bench for Meta&apos;s WhatsApp connection. Real clients connect their own numbers from their own Settings.</p>
      </div>

      <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5">
        <h2 className="text-sm font-bold">Server settings</h2>
        <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
          {checks.map((check) => (
            <li key={check.name} className="flex items-center gap-2 text-xs">
              {check.present ? <CheckCircle2 className="size-4 text-emerald-600" /> : <CircleAlert className="size-4 text-red-600" />}
              <code className="font-mono text-[11px]">{check.name}</code>
              <span className={check.present ? "text-emerald-700" : "text-red-700"}>{check.present ? "set" : "missing"}</span>
            </li>
          ))}
        </ul>
        {missing.length > 0 && <p className="mt-3 text-[11px] text-red-700">Add the missing values to the server&apos;s environment file and restart the app.</p>}
        <div className="mt-4 rounded-xl bg-[#F5F8FF] p-3 text-xs">
          <p className="font-semibold text-foreground">Webhook address for Meta</p>
          <code className="mt-1 block break-all font-mono text-[11px] text-neutral-700">{webhookUrl}</code>
          <p className="mt-1 text-[11px] text-neutral-500">Meta needs an address it can reach on the internet. On a laptop, use a tunnel and put the tunnel&apos;s address in front of /api/whatsapp/webhook. Subscribe to the <b>messages</b> field.</p>
        </div>
      </section>

      <WhatsAppDiagnostics
        organizations={organizations}
        linked={linked ? { organizationId: linked.organization.id, organizationName: linked.organization.name } : null}
        hasToken={Boolean(env.WHATSAPP_ACCESS_TOKEN)}
      />

      <WhatsAppRates rates={(["MARKETING", "UTILITY", "AUTHENTICATION"] as const).map((category) => ({ category, price: String(Number(rates.find((rate) => rate.category === category)?.price ?? 0)) }))} />

      <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5">
        <h2 className="text-sm font-bold">Latest messages</h2>
        {messages.length === 0 ? <p className="mt-2 text-xs text-neutral-500">Nothing yet.</p> : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-xs">
              <thead className="text-[11px] uppercase tracking-wide text-neutral-500"><tr><th className="py-2 pr-3">Time</th><th className="pr-3">Workspace</th><th className="pr-3">Direction</th><th className="pr-3">Person</th><th className="pr-3">Message</th><th className="pr-3">Status</th><th>Billed as</th></tr></thead>
              <tbody className="divide-y divide-[#EEF2FB]">
                {messages.map((message) => (
                  <tr key={message.id}>
                    <td className="whitespace-nowrap py-2 pr-3 text-neutral-500">{ago(message.createdAt)}</td>
                    <td className="pr-3">{message.organization.name}</td>
                    <td className="pr-3">{message.direction === "INBOUND" ? "In" : "Out"}</td>
                    <td className="pr-3 font-mono text-[11px]">{message.contactPhone}</td>
                    <td className="max-w-[260px] truncate pr-3">{message.templateName ? `Template: ${message.templateName}` : (message.body ?? message.kind)}</td>
                    <td className="pr-3"><span className={message.status === "FAILED" ? "text-red-700" : "text-neutral-800"}>{message.status}</span>{message.errorMessage ? <span className="block text-[10px] text-red-600">{message.errorMessage}</span> : null}</td>
                    <td>{message.pricingCategory ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5">
        <h2 className="text-sm font-bold">Latest webhooks from Meta</h2>
        {events.length === 0 ? <p className="mt-2 text-xs text-neutral-500">Nothing has arrived yet.</p> : (
          <ul className="mt-3 divide-y divide-[#EEF2FB] text-xs">
            {events.map((event) => (
              <li key={event.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2">
                <span className="text-neutral-500">{ago(event.receivedAt)}</span>
                <span className="font-semibold">{event.field}</span>
                <span className={event.signatureValid ? "text-emerald-700" : "text-red-700"}>{event.signatureValid ? "signature ok" : "bad signature"}</span>
                <span className={event.error ? "text-red-700" : event.processedAt ? "text-emerald-700" : "text-amber-700"}>{event.error ? `failed: ${event.error}` : event.processedAt ? "processed" : "waiting"}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
