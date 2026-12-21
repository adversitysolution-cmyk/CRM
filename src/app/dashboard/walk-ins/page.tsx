import type { Metadata } from "next"
import Link from "next/link"
import QRCode from "qrcode"
import { QrCode } from "lucide-react"
import { requireOrg } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { campaignPublicBase } from "@/lib/campaign-delivery"
import { ensureStaffCodes } from "@/lib/staff-link"
import { AskStaffIdToggle, CopyLink } from "@/components/walk-ins/walk-in-controls"
import { WhatsAppShareLink } from "@/components/share/whatsapp-share-link"

export const metadata: Metadata = { title: "Walk-in links" }
export const dynamic = "force-dynamic"

export default async function WalkInsPage({ searchParams }: { searchParams: Promise<{ form?: string }> }) {
  const { organization, membership, user } = await requireOrg()
  const manager = membership.role === "OWNER" || membership.role === "ADMIN"
  const { form: formParam } = await searchParams
  await ensureStaffCodes(organization.id)
  const forms = await prisma.leadForm.findMany({ where: { organizationId: organization.id, deletedAt: null, status: "PUBLISHED", kind: "LEAD_CAPTURE", destination: "LEADS" }, orderBy: { createdAt: "asc" }, select: { id: true, name: true, askStaffId: true } })
  const form = forms.find((row) => row.id === formParam) ?? forms[0]
  const people = await prisma.membership.findMany({
    where: { organizationId: organization.id, role: { in: ["TELECALLER", "MEMBER"] }, user: { active: true }, ...(manager ? {} : { userId: user.id }) },
    orderBy: { createdAt: "asc" },
    select: { userId: true, staffCode: true, title: true, user: { select: { name: true } } },
  })
  const rows = form
    ? await Promise.all(people.map(async (person) => {
        const link = `${campaignPublicBase()}/f/${form.id}?ref=${person.staffCode}`
        return { ...person, link, qr: await QRCode.toDataURL(link, { width: 480, margin: 2, errorCorrectionLevel: "M" }) }
      }))
    : []

  return (
    <div className="max-w-4xl space-y-6 pb-10">
      <div className="border-b border-[#DDE5F7] pb-5">
        <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-neutral-500"><QrCode className="size-4" /> Walk-ins</div>
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">{manager ? "Walk-in links" : "My walk-in QR"}</h1>
        <p className="mt-1 max-w-2xl text-xs text-neutral-600 sm:text-sm">When a customer in the store scans a salesperson&apos;s QR code, or uses their link or Staff ID, the lead goes straight to that person and nobody else. Sales are counted for them in the reports.</p>
      </div>

      {!form ? (
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">There is no published lead form yet. {manager ? <>Create and publish one under <Link href="/dashboard/forms" className="font-semibold underline">Forms</Link>, then come back.</> : "Ask your manager to publish a form."}</p>
      ) : (
        <>
          {forms.length > 1 && (
            <div className="flex flex-wrap gap-2">
              {forms.map((row) => <Link key={row.id} href={`/dashboard/walk-ins?form=${row.id}`} className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${row.id === form.id ? "border-brand bg-brand/10 text-foreground" : "border-[#C7D1EE] text-neutral-600"}`}>{row.name}</Link>)}
            </div>
          )}
          {manager && <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5"><h2 className="text-sm font-bold text-foreground">Typed Staff ID</h2><div className="mt-3"><AskStaffIdToggle formId={form.id} initial={form.askStaffId} /></div></section>}
          <ul className="grid gap-4 sm:grid-cols-2">
            {rows.map((row) => (
              <li key={row.userId} className="rounded-2xl border border-[#DCE3F5] bg-white p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0"><p className="truncate text-sm font-bold text-foreground">{row.user.name}</p><p className="truncate text-[11px] text-neutral-500">{row.title ?? "Telecaller"}</p></div>
                  <span className="rounded-md border border-[#C7D1EE] bg-[#F5F8FF] px-2 py-1 font-mono text-xs font-semibold text-foreground" title="Staff ID">{row.staffCode}</span>
                </div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={row.qr} alt={`QR code for ${row.user.name}`} width={200} height={200} className="mx-auto mt-4 size-48 rounded-lg border border-[#E5EBFA]" />
                <p className="mt-3 break-all text-center text-[10px] text-neutral-500">{row.link}</p>
                <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                  <CopyLink link={row.link} />
                  <WhatsAppShareLink text={`Hi, this is ${row.user.name ?? "your contact"} from ${organization.name}. Share your details here so I can help with your enquiry: ${row.link}`} />
                  <a href={row.qr} download={`${row.user.name ?? "staff"}-${row.staffCode}.png`} className="inline-flex h-8 items-center rounded-lg border border-[#C7D1EE] px-2.5 text-[11px] font-semibold text-foreground hover:bg-[#F5F8FF]">Download QR</a>
                </div>
              </li>
            ))}
          </ul>
          {rows.length === 0 && <p className="text-xs text-neutral-500">No telecallers yet. Add them under My team.</p>}
        </>
      )}
    </div>
  )
}
