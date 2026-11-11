import { NextResponse } from "next/server"
import { getSession } from "@/lib/session"
import { prisma } from "@/lib/db"
import { renderQuotationPdf } from "@/lib/pdf/quotation-pdf"

/** Session-authenticated PDF download — rendered on demand, nothing is stored. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const membership = await prisma.membership.findFirst({ where: { userId: session.user.id } })
  if (!membership) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { id } = await params
  const quotation = await prisma.quotation.findFirst({
    where: {
      id,
      organizationId: membership.organizationId,
      ...(membership.role === "TELECALLER" || membership.role === "MEMBER"
        ? { lead: { assignedToId: session.user.id } }
        : {}),
    },
    include: {
      lines: { orderBy: { position: "asc" } },
      lead: { select: { name: true, email: true, phone: true } },
      organization: { select: { name: true, quotationTermsText: true, quotationValidityDays: true } },
    },
  })
  if (!quotation) return NextResponse.json({ error: "Not found" }, { status: 404 })

  const pdfBuffer = await renderQuotationPdf({
    number: quotation.number,
    organizationName: quotation.organization.name,
    createdAt: quotation.createdAt,
    validUntil: new Date(quotation.createdAt.getTime() + quotation.organization.quotationValidityDays * 24 * 60 * 60 * 1000),
    termsText: quotation.organization.quotationTermsText,
    leadName: quotation.lead.name,
    leadEmail: quotation.lead.email,
    leadPhone: quotation.lead.phone,
    lines: quotation.lines.map((l) => ({ description: l.description, quantity: l.quantity, unitPrice: Number(l.unitPrice) })),
    taxRate: quotation.taxRate ? Number(quotation.taxRate) : null,
    discount: quotation.discount ? Number(quotation.discount) : null,
    notes: quotation.notes,
  })

  return new NextResponse(new Uint8Array(pdfBuffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${quotation.number}.pdf"`,
    },
  })
}
