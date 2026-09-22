"use client"

import * as React from "react"
import Link from "next/link"
import { ArrowRight, Check } from "lucide-react"
import { Button } from "@/components/ui/button"
import { HeroPreview } from "./hero-preview"

export function Hero() {
  return (
    <section className="relative overflow-hidden pt-8 pb-14 md:pt-12 md:pb-16 bg-[#FAF8F5]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Centered Pitch */}
        <div className="mx-auto max-w-3xl text-center">
          {/* Clean announcement tag without dots */}
          <div className="inline-flex items-center gap-2 rounded-full border border-[#E2DFD8] bg-white px-4 py-1.5 text-xs font-semibold text-neutral-800 shadow-xs">
            <span>Multi-Channel Lead Ingestion Engine</span>
            <span className="text-neutral-400">/</span>
            <span className="text-neutral-600">Zero Lost Leads</span>
            <ArrowRight className="size-3 text-neutral-500" />
          </div>

          {/* Main Headline */}
          <h1 className="mt-6 text-4xl font-extrabold tracking-tight text-neutral-900 sm:text-6xl">
            One Universal Inbox For{" "}
            <span className="text-indigo-600">Every Lead</span> You Generate.
          </h1>

          {/* Subheading */}
          <p className="mt-5 text-base sm:text-lg text-neutral-600 leading-relaxed max-w-2xl mx-auto">
            Stop losing leads between scattered spreadsheets and disconnected forms. LeadHub unifies Meta Ads, Google Forms, Microsoft Forms, Google Ads, and websites into a single real-time dashboard.
          </p>

          {/* CTA Buttons */}
          <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Button
              asChild
              size="lg"
              className="w-full sm:w-auto h-11 rounded-xl bg-neutral-900 px-7 text-sm font-semibold text-white shadow-sm transition-all hover:bg-neutral-800 hover:shadow-md"
            >
              <Link href="/signup">
                <span>Start Collecting Leads Free</span>
                <ArrowRight className="ml-2 size-4" />
              </Link>
            </Button>
            <Button
              asChild
              size="lg"
              variant="outline"
              className="w-full sm:w-auto h-11 rounded-xl border-[#D8D5CD] bg-white px-7 text-sm font-medium text-neutral-800 hover:bg-[#F2EFE9]"
            >
              <a href="#how-it-works">
                <span>See How It Works</span>
              </a>
            </Button>
          </div>

          {/* Clean trust row without dots */}
          <div className="mt-8 flex flex-wrap items-center justify-center gap-x-8 gap-y-2 text-xs font-medium text-neutral-600">
            <div className="flex items-center gap-1.5">
              <Check className="size-3.5 text-neutral-900" />
              <span>Self-Hosted & Private</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Check className="size-3.5 text-neutral-900" />
              <span>Automated Excel (.xlsx) Exports</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Check className="size-3.5 text-neutral-900" />
              <span>AES-256 Encrypted Security</span>
            </div>
          </div>
        </div>

        {/* Hero Interactive App Mockup */}
        <div className="mt-10 sm:mt-12">
          <HeroPreview />
        </div>
      </div>
    </section>
  )
}
