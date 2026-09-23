import { redirect } from "next/navigation"
import Link from "next/link"
import type { Metadata } from "next"
import { Layers, PauseCircle } from "lucide-react"
import { requireUser } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { SignOutButton } from "@/components/sign-out-button"
import { logOut } from "@/actions/auth"

export const metadata: Metadata = { title: "Service paused — LeadHub CRM" }

const SUPPORT_EMAIL = process.env.ADMIN_SUPPORT_EMAIL || "support@leadhub.local"

export default async function SuspendedPage() {
  const user = await requireUser()

  const membership = await prisma.membership.findFirst({
    where: { userId: user.id },
    include: { organization: true },
    orderBy: { createdAt: "asc" },
  })

  // Not actually suspended (or no org at all) — this page has nothing to show them.
  if (!membership || membership.organization.subscriptionStatus !== "SUSPENDED") {
    redirect("/dashboard")
  }

  return (
    <div className="flex min-h-svh flex-col items-center justify-center bg-[#FAF8F5] px-4 py-12">
      <Link href="/" className="mb-6 flex items-center gap-2.5 group">
        <div className="flex size-9 items-center justify-center rounded-xl bg-neutral-900 text-white shadow-sm transition-transform group-hover:scale-105">
          <Layers className="size-4.5 text-white" />
        </div>
        <div className="flex items-center gap-2">
          <span className="text-lg font-bold tracking-tight text-neutral-900">LeadHub</span>
          <span className="rounded-md border border-[#E2DFD8] bg-[#F2EFE9] px-1.5 py-0.5 text-[11px] font-semibold text-neutral-700">
            CRM
          </span>
        </div>
      </Link>

      <div className="w-full max-w-md rounded-2xl border border-[#E2DFD8] bg-white p-6 sm:p-8 shadow-[0_16px_50px_rgba(0,0,0,0.05)] text-center">
        <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-xl bg-amber-50 border border-amber-100">
          <PauseCircle className="size-6 text-amber-600" />
        </div>
        <h1 className="text-xl font-bold tracking-tight text-neutral-900">Service paused</h1>
        <p className="mt-2 text-sm text-neutral-600">
          Access to <span className="font-semibold text-neutral-900">{membership.organization.name}</span> has
          been paused. This is usually a billing issue — your data is safe and nothing has been deleted.
        </p>
        <p className="mt-4 text-xs text-neutral-500">
          Contact your account manager or email{" "}
          <a href={`mailto:${SUPPORT_EMAIL}`} className="font-semibold text-neutral-800 underline underline-offset-2">
            {SUPPORT_EMAIL}
          </a>{" "}
          to restore access.
        </p>

        <div className="mt-6 pt-5 border-t border-[#ECE9E2]">
          <form action={logOut}>
            <SignOutButton className="mx-auto flex items-center gap-2 rounded-xl border border-[#D8D5CD] bg-white px-4 py-2 text-xs font-semibold text-neutral-700 hover:bg-[#F4F1EA] shadow-2xs transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-wait">
              Sign out
            </SignOutButton>
          </form>
        </div>
      </div>
    </div>
  )
}
