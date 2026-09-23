import { redirect } from "next/navigation"
import Link from "next/link"
import type { Metadata } from "next"
import { Layers, KeyRound } from "lucide-react"
import { requireUser } from "@/lib/auth"
import { SetPasswordForm } from "@/components/auth/set-password-form"

export const metadata: Metadata = { title: "Set your password — LeadHub CRM" }

export default async function SetPasswordPage() {
  const user = await requireUser()
  if (!user.mustChangePassword) redirect("/dashboard")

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

      <div className="w-full max-w-md rounded-2xl border border-[#E2DFD8] bg-white p-6 sm:p-8 shadow-[0_16px_50px_rgba(0,0,0,0.05)]">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex size-10 items-center justify-center rounded-xl bg-[#F2EFE9] border border-[#E2DFD8]">
            <KeyRound className="size-4.5 text-neutral-700" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-neutral-900">Set your password</h1>
          <p className="mt-1.5 text-xs sm:text-sm text-neutral-600">
            Welcome, {user.name.split(" ")[0]}. Choose a new password to finish setting up your account.
          </p>
        </div>

        <SetPasswordForm />
      </div>
    </div>
  )
}
