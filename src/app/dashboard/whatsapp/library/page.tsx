import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { requireOrg } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { formatBytes } from "@/lib/library-rules"
import { formatInZone } from "@/lib/timezone"
import { FileLibraryManager } from "@/components/library/file-library-manager"

export const metadata: Metadata = { title: "File library" }
export const dynamic = "force-dynamic"

export default async function FileLibraryPage() {
  const { organization, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") redirect("/dashboard")
  const files = await prisma.libraryFile.findMany({
    where: { organizationId: organization.id, archivedAt: null },
    orderBy: { createdAt: "desc" },
    select: { id: true, title: true, description: true, fileName: true, mimeType: true, byteSize: true, createdAt: true, _count: { select: { links: true } }, links: { select: { clickCount: true } } },
  })
  return (
    <div className="max-w-4xl space-y-6">
      <div className="border-b border-[#DDE5F7] pb-5">
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">File library</h1>
        <p className="mt-1 text-xs text-neutral-600 sm:text-sm">
          Keep your price list and brochures here. A telecaller can send one in a WhatsApp chat, or add a link to it in a message or email, and you will see when the customer opens it. When prices change, upload the new file and remove the old one.
        </p>
      </div>
      <FileLibraryManager
        files={files.map((file) => ({
          id: file.id,
          title: file.title,
          description: file.description,
          fileName: file.fileName,
          isImage: file.mimeType.startsWith("image/"),
          size: formatBytes(file.byteSize),
          added: formatInZone(file.createdAt, organization.timezone).split(",").slice(0, 2).join(","),
          sent: file._count.links,
          opens: file.links.reduce((sum, link) => sum + link.clickCount, 0),
        }))}
      />
    </div>
  )
}
