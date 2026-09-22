import Link from "next/link"
import type { Metadata } from "next"
import { Layers, Check } from "lucide-react"
import { SignUpForm } from "@/components/auth/signup-form"

export const metadata: Metadata = {
  title: "Create workspace — LeadHub CRM",
  description: "Start collecting leads from Meta, Google Forms, and Webhooks in one place.",
}

export default function SignUpPage() {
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
          <h1 className="text-2xl font-bold tracking-tight text-neutral-900">Create your account</h1>
          <p className="mt-1.5 text-xs sm:text-sm text-neutral-600">
            Start unifying leads from Meta Ads, Google Forms, and your websites.
          </p>
        </div>

        <SignUpForm />

        <div className="mt-6 pt-5 border-t border-[#ECE9E2] text-center text-xs text-neutral-600">
          Already have an account?{" "}
          <Link href="/login" className="font-semibold text-neutral-900 underline underline-offset-4 hover:text-indigo-600 transition-colors">
            Sign in
          </Link>
        </div>
      </div>

      {/* Trust Points */}
      <div className="mt-8 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-neutral-500">
        <span className="flex items-center gap-1.5">
          <Check className="size-3 text-neutral-700" /> Free to get started
        </span>
        <span className="flex items-center gap-1.5">
          <Check className="size-3 text-neutral-700" /> No credit card required
        </span>
        <span className="flex items-center gap-1.5">
          <Check className="size-3 text-neutral-700" /> AES-256 encrypted
        </span>
      </div>
    </div>
  )
}
