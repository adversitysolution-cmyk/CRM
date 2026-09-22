"use client"

import * as React from "react"
import Link from "next/link"
import { ArrowRight, Check, Sparkles } from "lucide-react"
import { Button } from "@/components/ui/button"

export function CtaSection() {
  return (
    <section className="py-14 sm:py-18 border-t border-[#E7E5E0] bg-[#FAF8F5]">
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        <div className="rounded-3xl border border-[#E2DFD8] bg-white p-8 sm:p-12 text-center shadow-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-200 bg-violet-50 px-3 py-1 text-xs font-bold text-violet-800">
            <Sparkles className="size-3.5" />
            <span>Launch in Under 2 Minutes</span>
          </span>

          <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-neutral-900 sm:text-5xl">
            Ready to empower your telecallers and 3x your lead conversion?
          </h2>

          <p className="mt-4 text-base sm:text-lg text-neutral-600 max-w-2xl mx-auto leading-relaxed">
            Eliminate lead leakage between ad managers and disjointed spreadsheets. Stream leads from Meta, Google, and your website directly into prioritized telecaller queues with instant Gemini AI call scripts.
          </p>

          <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Button
              asChild
              size="lg"
              className="w-full sm:w-auto h-12 rounded-xl bg-neutral-900 px-8 text-sm font-semibold text-white shadow-sm transition-all hover:bg-neutral-800 hover:shadow-md"
            >
              <Link href="/signup">
                <span>Create Your Sales Workspace Free</span>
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
                <span>Sign in to Workspace</span>
              </Link>
            </Button>
          </div>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-medium text-neutral-600">
            <span className="flex items-center gap-1.5">
              <Check className="size-3.5 text-neutral-900" /> Instant Meta &amp; Webhook setup
            </span>
            <span className="flex items-center gap-1.5">
              <Check className="size-3.5 text-neutral-900" /> Unlimited telecallers &amp; leads
            </span>
            <span className="flex items-center gap-1.5">
              <Check className="size-3.5 text-neutral-900" /> Powered by Gemini 3.6 Flash
            </span>
          </div>
        </div>
      </div>
    </section>
  )
}
