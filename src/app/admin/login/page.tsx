import type { Metadata } from "next"
import { ShieldAlert, Lock } from "lucide-react"
import { AdminLoginForm } from "@/components/admin/admin-login-form"

export const metadata: Metadata = {
  title: "Admin Sign In — LeadHub",
  robots: { index: false, follow: false },
}

export default function AdminLoginPage() {
  return (
    <div className="flex min-h-svh flex-col items-center justify-center bg-neutral-950 px-4 py-12">
      <div className="mb-6 flex items-center gap-2.5">
        <div className="flex size-9 items-center justify-center rounded-xl bg-rose-600 text-white shadow-sm">
          <ShieldAlert className="size-4.5 text-white" />
        </div>
        <div className="flex items-center gap-2">
          <span className="text-lg font-bold tracking-tight text-white">LeadHub</span>
          <span className="rounded-md border border-neutral-700 bg-neutral-900 px-1.5 py-0.5 text-[11px] font-semibold text-neutral-300">
            Admin
          </span>
        </div>
      </div>

      <div className="w-full max-w-md rounded-2xl border border-neutral-800 bg-neutral-900 p-6 sm:p-8 shadow-[0_16px_50px_rgba(0,0,0,0.4)]">
        <div className="mb-6 text-center">
          <h1 className="text-2xl font-bold tracking-tight text-white">Restricted access</h1>
          <p className="mt-1.5 text-xs sm:text-sm text-neutral-400">
            This console is for LeadHub platform administrators only.
          </p>
        </div>

        <AdminLoginForm />
      </div>

      <div className="mt-8 flex items-center gap-2 text-xs text-neutral-500">
        <Lock className="size-3.5" />
        <span>Every sign-in attempt is logged and audited</span>
      </div>
    </div>
  )
}
