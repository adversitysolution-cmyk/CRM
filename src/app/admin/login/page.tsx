import type { Metadata } from "next"
import { Lock } from "lucide-react"
import { AdminLoginForm } from "@/components/admin/admin-login-form"

export const metadata: Metadata = {
  title: "Admin Sign In",
  robots: { index: false, follow: false },
}

// Rendered per request, never prerendered: a prerendered copy ships with the build's server-action id and
// a proxy that caches it (s-maxage) keeps serving a stale id after the next deploy, so Sign in returns 404.
export const dynamic = "force-dynamic"

export default function AdminLoginPage() {
  return (
    <div className="flex min-h-svh flex-col items-center justify-center bg-[#F5F8FF] px-4 py-12">
      {/* Brand Header */}
      <div className="mb-6 flex items-center gap-2.5">
        <span aria-hidden className="size-7 shrink-0 rounded-full bg-brand-dot shadow-[0_2px_8px_-2px_rgba(225,29,29,0.55)] transition-transform group-hover:scale-105" />
        <div className="flex items-center gap-2">
          <span className="text-xl font-extrabold tracking-tight text-brand">LeadHub</span>
          <span className="rounded-md border border-[#DCE3F5] bg-[#ECF1FF] px-2 py-0.5 text-[11px] font-semibold text-neutral-700">
            Admin
          </span>
        </div>
      </div>

      {/* Main Card */}
      <div className="w-full max-w-md rounded-2xl border border-[#DCE3F5] bg-white p-6 sm:p-8 shadow-xs">
        <div className="mb-6 text-center">
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground">Restricted Access</h1>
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
