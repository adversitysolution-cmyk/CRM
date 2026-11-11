import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { requireOrg } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { QuickReplyManager } from "@/components/library/quick-reply-manager"

export const metadata: Metadata = { title: "Saved replies" }
export const dynamic = "force-dynamic"

export default async function SavedRepliesPage() {
  const { organization, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") redirect("/dashboard")
  const replies = await prisma.quickReply.findMany({ where: { organizationId: organization.id }, orderBy: [{ active: "desc" }, { uses: "desc" }, { title: "asc" }] })
  return (
    <div className="max-w-4xl space-y-6">
      <div className="border-b border-[#DDE5F7] pb-5">
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">Saved replies</h1>
        <p className="mt-1 text-xs text-neutral-600 sm:text-sm">
          Write the answers your team gives again and again, once. A telecaller picks one while chatting, can change it, and then sends it. Nothing is sent automatically.
        </p>
      </div>
      <QuickReplyManager replies={replies.map((reply) => ({ id: reply.id, title: reply.title, body: reply.body, active: reply.active, uses: reply.uses }))} />
    </div>
  )
}
