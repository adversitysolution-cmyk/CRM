"use client"

import * as React from "react"
import Link from "next/link"
import { ArrowRight, Check } from "lucide-react"
import { Button } from "@/components/ui/button"

export function CtaSection() {
  return (
    <section className="py-14 sm:py-16 border-t border-[#E7E5E0] bg-[#FAF8F5]">
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        <div className="rounded-3xl border border-[#E2DFD8] bg-white p-8 sm:p-12 text-center shadow-xs">
          <span className="text-xs font-bold uppercase tracking-wider text-indigo-700">
            Quick Deployment
          </span>

          <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-neutral-900 sm:text-5xl">
            Start collecting leads in one central dashboard.
          </h2>

          <p className="mt-4 text-base sm:text-lg text-neutral-600 max-w-2xl mx-auto leading-relaxed">
            Eliminate lead leakage between ad managers and disjointed forms. Deploy LeadHub today and unify your lead flow.
          </p>

          <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Button
              asChild
              size="lg"
              className="w-full sm:w-auto h-12 rounded-xl bg-neutral-900 px-8 text-sm font-semibold text-white shadow-sm transition-all hover:bg-neutral-800 hover:shadow-md"
            >
              <Link href="/signup">
                <span>Create Workspace Free</span>
                <ArrowRight className="ml-2 size-4" />
              </Link>
            </Button>
            <Button
              asChild
              size="lg"
              variant="outline"
              className="w-full sm:w-auto h-12 rounded-xl border-[#D8D5CD] bg-white px-8 text-sm font-medium text-neutral-800 hover:bg-[#F4F1EA]"
            >
              <Link href="/login">
                <span>Sign in</span>
              </Link>
            </Button>
          </div>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-medium text-neutral-600">
            <span className="flex items-center gap-1.5">
              <Check className="size-3.5 text-neutral-900" /> No credit card required
            </span>
            <span className="flex items-center gap-1.5">
              <Check className="size-3.5 text-neutral-900" /> Unlimited incoming leads
            </span>
            <span className="flex items-center gap-1.5">
              <Check className="size-3.5 text-neutral-900" /> 100% self-hosted privacy
            </span>
          </div>
        </div>
      </div>
    </section>
  )
}
