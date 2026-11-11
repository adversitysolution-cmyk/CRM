import Link from "next/link"
import type { Metadata } from "next"
import { Check } from "lucide-react"
import { CallbackRequestForm } from "@/components/auth/callback-request-form"

export const metadata: Metadata = {
  title: "Request a callback",
  description: "Tell us about your team and we'll set up your workspace on the right plan.",
}

export default function RequestCallbackPage() {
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
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Request a callback</h1>
          <p className="mt-1.5 text-xs sm:text-sm text-neutral-600">
            No self-serve signup — tell us a bit about your team and we&apos;ll set your workspace up
            on a plan that fits, then send you login details.
          </p>
        </div>

        <CallbackRequestForm />

        <div className="mt-6 pt-5 border-t border-[#E5EBFA] text-center text-xs text-neutral-600">
          Already have an account?{" "}
          <Link href="/login" className="font-semibold text-foreground underline underline-offset-4 hover:text-indigo-600 transition-colors">
            Sign in
          </Link>
        </div>
      </div>

      {/* Trust Points */}
      <div className="mt-8 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-neutral-500">
        <span className="flex items-center gap-1.5">
          <Check className="size-3 text-neutral-700" /> We&apos;ll call or email you back
        </span>
        <span className="flex items-center gap-1.5">
          <Check className="size-3 text-neutral-700" /> You pick a plan on the call
        </span>
        <span className="flex items-center gap-1.5">
          <Check className="size-3 text-neutral-700" /> AES-256 encrypted
        </span>
      </div>
    </div>
  )
}
