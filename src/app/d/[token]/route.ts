import { after } from "next/server"
import { prisma } from "@/lib/db"
import { getStorage } from "@/lib/storage"
import { recordView } from "@/lib/tracked-links"
import { linkIsOpen } from "@/lib/link-rules"

export const dynamic = "force-dynamic"

/**
 * A file we sent a customer (a price list). The address cannot be guessed. Opening it is recorded for the lead's owner.
 * A file the owner has taken out of the library stops being served, so an old price list cannot keep circulating.
 */
export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const link = await prisma.trackedLink.findUnique({
    where: { token },
    select: { kind: true, revokedAt: true, expiresAt: true, file: { select: { key: true, mimeType: true, fileName: true, archivedAt: true, organization: { select: { subscriptionStatus: true } } } } },
  })
  const file = link?.kind === "FILE" ? link.file : null
  if (!file || file.organization.subscriptionStatus === "SUSPENDED") return new Response("Not found", { status: 404 })
  if (file.archivedAt || (link && !linkIsOpen(link))) return new Response("This file is no longer available. Please ask us for the latest one.", { status: 410, headers: { "Content-Type": "text/plain; charset=utf-8" } })
  const bytes = await getStorage().get(file.key)
  if (!bytes) return new Response("Not found", { status: 404 })
  const userAgent = request.headers.get("user-agent")
  after(() => recordView(token, userAgent))
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": file.mimeType,
      "Content-Disposition": `inline; filename="${file.fileName.replace(/[^A-Za-z0-9 _.()-]/g, "_")}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex",
    },
  })
}
