import type { Metadata } from "next"
import { ShieldAlert, Lock } from "lucide-react"
import { AdminLoginForm } from "@/components/admin/admin-login-form"

export const metadata: Metadata = {
  title: "Admin Sign In — LeadHub",
  robots: { index: false, follow: false },
}

export default function AdminLoginPage() {
  return (
    <div className="flex min-h-svh flex-col items-center justify-center bg-[#FAF8F5] px-4 py-12">
      {/* Brand Header */}
      <div className="mb-6 flex items-center gap-2.5">
        <div className="flex size-9 items-center justify-center rounded-xl bg-neutral-900 text-white shadow-2xs">
          <ShieldAlert className="size-4.5 text-white" />
        </div>
        <div className="flex items-center gap-2">
          <span className="text-lg font-bold tracking-tight text-neutral-900">LeadHub</span>
          <span className="rounded-md border border-[#E2DFD8] bg-[#F4F1EB] px-2 py-0.5 text-[11px] font-semibold text-neutral-700">
            Admin
          </span>
        </div>
      </div>

      {/* Main Card */}
      <div className="w-full max-w-md rounded-2xl border border-[#E2DFD8] bg-white p-6 sm:p-8 shadow-xs">
        <div className="mb-6 text-center">
          <h1 className="text-2xl font-extrabold tracking-tight text-neutral-900">Restricted Access</h1>
          <p className="mt-1.5 text-xs sm:text-sm text-neutral-600">
            LeadHub platform administration & infrastructure console.
          </p>
        </div>

        <AdminLoginForm />
      </div>

      {/* Security Audit Footer */}
      <div className="mt-8 flex items-center gap-2 text-xs text-neutral-500">
        <Lock className="size-3.5" />
        <span>Every sign-in attempt is logged and audited</span>
      </div>
    </div>
  )
}
