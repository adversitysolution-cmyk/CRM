import Link from "next/link"
import type { Metadata } from "next"
import { Lock } from "lucide-react"
import { LoginForm } from "@/components/auth/login-form"

export const metadata: Metadata = {
  title: "Sign in",
  description: "Log in to your unified lead dashboard.",
}

export default function LoginPage() {
  return (
    <div className="flex min-h-svh flex-col items-center justify-center bg-[#F5F8FF] px-4 py-12">
      {/* Brand Logo Header */}
      <Link href="/" className="mb-6 flex items-center gap-2.5 group">
        <span aria-hidden className="size-7 shrink-0 rounded-full bg-brand-dot shadow-[0_2px_8px_-2px_rgba(225,29,29,0.55)] transition-transform group-hover:scale-105" />
        <div className="flex items-center gap-2">
          <span className="text-xl font-extrabold tracking-tight text-brand">
            LeadHub
          </span>
          <span className="rounded-md border border-[#DCE3F5] bg-[#E9EFFF] px-1.5 py-0.5 text-[11px] font-semibold text-neutral-700">
            CRM
          </span>
        </div>
      </Link>

      {/* Main Card */}
      <div className="w-full max-w-md rounded-2xl border border-[#DCE3F5] bg-white p-6 sm:p-8 shadow-[0_16px_50px_rgba(0,0,0,0.05)]">
        <div className="mb-6 text-center">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Welcome back</h1>
          <p className="mt-1.5 text-xs sm:text-sm text-neutral-600">
            Sign in to access your unified lead pipeline and exports.
          </p>
        </div>

        <LoginForm />

        <div className="mt-6 pt-5 border-t border-[#E5EBFA] text-center text-xs text-neutral-600">
          New to LeadHub?{" "}
          <Link href="/request-callback" className="font-semibold text-foreground underline underline-offset-4 hover:text-indigo-600 transition-colors">
            Request a callback
          </Link>
        </div>
      </div>

      {/* Trust Footer */}
      <div className="mt-8 flex items-center gap-2 text-xs text-neutral-500">
        <Lock className="size-3.5" />
        <span>End-to-end encrypted session • Scrypt password security</span>
      </div>
    </div>
  )
}
