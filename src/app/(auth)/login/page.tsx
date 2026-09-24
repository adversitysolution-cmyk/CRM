import Link from "next/link"
import type { Metadata } from "next"
import { Layers, Lock } from "lucide-react"
import { LoginForm } from "@/components/auth/login-form"

export const metadata: Metadata = {
  title: "Sign in — LeadHub CRM",
  description: "Log in to your unified lead dashboard.",
}

export default function LoginPage() {
  return (
    <div className="flex min-h-svh flex-col items-center justify-center bg-[#FAF8F5] px-4 py-12">
      {/* Brand Logo Header */}
      <Link href="/" className="mb-6 flex items-center gap-2.5 group">
        <div className="flex size-9 items-center justify-center rounded-xl bg-neutral-900 text-white shadow-sm transition-transform group-hover:scale-105">
          <Layers className="size-4.5 text-white" />
        </div>
        <div className="flex items-center gap-2">
          <span className="text-lg font-bold tracking-tight text-neutral-900">
            LeadHub
          </span>
          <span className="rounded-md border border-[#E2DFD8] bg-[#F2EFE9] px-1.5 py-0.5 text-[11px] font-semibold text-neutral-700">
            CRM
          </span>
        </div>
      </Link>

      {/* Main Card */}
      <div className="w-full max-w-md rounded-2xl border border-[#E2DFD8] bg-white p-6 sm:p-8 shadow-[0_16px_50px_rgba(0,0,0,0.05)]">
        <div className="mb-6 text-center">
          <h1 className="text-2xl font-bold tracking-tight text-neutral-900">Welcome back</h1>
          <p className="mt-1.5 text-xs sm:text-sm text-neutral-600">
            Sign in to access your unified lead pipeline and exports.
          </p>
        </div>

        <LoginForm />

        <div className="mt-6 pt-5 border-t border-[#ECE9E2] text-center text-xs text-neutral-600">
          New to LeadHub?{" "}
          <Link href="/request-callback" className="font-semibold text-neutral-900 underline underline-offset-4 hover:text-indigo-600 transition-colors">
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
