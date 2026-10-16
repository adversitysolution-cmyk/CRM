"use client"

import * as React from "react"
import Link from "next/link"
import { ArrowRight, Sparkles, PhoneCall, ShieldCheck, Zap } from "lucide-react"
import { Button } from "@/components/ui/button"
import { HeroPreview } from "./hero-preview"

export function Hero() {
  return (
    <section className="relative overflow-hidden pt-8 pb-14 md:pt-12 md:pb-16 bg-[#FAF8F5]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Centered Pitch */}
        <div className="mx-auto max-w-3xl text-center">
          {/* Announcement tag with AI & Telecalling badge */}
          <div className="inline-flex items-center gap-2 rounded-full border border-[#E2DFD8] bg-white px-4 py-1.5 text-xs font-semibold text-neutral-800 shadow-xs">
            <span className="flex items-center gap-1 text-violet-700">
              <Sparkles className="size-3.5" />
              <span>Gemini 3.6 AI Powered</span>
            </span>
            <span className="text-neutral-300">/</span>
            <span className="text-neutral-700">Real-Time Telecaller CRM</span>
            <ArrowRight className="size-3 text-neutral-400" />
          </div>

          {/* Main Selling Headline */}
          <h1 className="mt-6 text-4xl font-extrabold tracking-tight text-neutral-900 sm:text-6xl sm:leading-[1.12]">
            Capture Every Lead.{" "}
            <span className="bg-gradient-to-r from-neutral-900 via-neutral-800 to-neutral-700 bg-clip-text text-transparent">
              Empower Telecallers with AI.
            </span>{" "}
            Close Deals Faster.
          </h1>

          {/* Subheading */}
          <p className="mt-5 text-base sm:text-lg text-neutral-600 leading-relaxed max-w-2xl mx-auto">
            Stop losing high-intent leads in scattered spreadsheets and slow email notifications. LeadHub streams inquiries from Meta (Instagram & Facebook), Google Ads, and forms directly into your telecallers&apos; queues — with instant AI call scripts that convert on the first touch.
          </p>

          {/* CTA Buttons */}
          <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Button
              asChild
              size="lg"
              className="w-full sm:w-auto h-11 rounded-xl bg-neutral-900 px-7 text-sm font-semibold text-white shadow-sm transition-all hover:bg-neutral-800 hover:shadow-md"
            >
              <Link href="/request-callback">
                <span>Request a Callback</span>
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

          {/* Core Feature Highlights */}
          <div className="mt-8 flex flex-wrap items-center justify-center gap-x-7 gap-y-2 text-xs font-medium text-neutral-600">
            <div className="flex items-center gap-1.5">
              <Zap className="size-3.5 text-neutral-900" />
              <span>Sub-Second Lead Routing</span>
            </div>
            <div className="flex items-center gap-1.5">
              <PhoneCall className="size-3.5 text-neutral-900" />
              <span>Prioritized Telecaller Queue</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Sparkles className="size-3.5 text-neutral-900" />
              <span>Personalized AI Call Scripts</span>
            </div>
            <div className="flex items-center gap-1.5">
              <ShieldCheck className="size-3.5 text-neutral-900" />
              <span>Private & Tenant Isolated</span>
            </div>
          </div>

          {/* Channel Logos / Ingestion Row */}
          <div className="mt-9 pt-7 border-t border-[#ECE9E2]">
            <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
              Instant Ingestion from Top Ad Channels & Forms
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2 sm:gap-3 text-xs font-semibold text-neutral-700">
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2DFD8] bg-white px-3 py-1.5 shadow-2xs">
                <svg className="size-3.5 text-[#E4405F]" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
                </svg>
                Instagram Lead Ads
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2DFD8] bg-white px-3 py-1.5 shadow-2xs">
                <svg className="size-3.5 text-[#1877F2]" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
                </svg>
                Facebook Forms
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2DFD8] bg-white px-3 py-1.5 shadow-2xs">
                <svg className="size-3.5 text-[#4285F4]" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                  <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                </svg>
                Google Ads & Forms
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2DFD8] bg-white px-3 py-1.5 shadow-2xs">
                <svg className="size-3.5 text-[#008272]" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M11.5 2H2v9.5h9.5V2zm10.5 0h-9.5v9.5H22V2zM11.5 12.5H2V22h9.5v-9.5zm10.5 0h-9.5V22H22v-9.5z" />
                </svg>
                Microsoft Forms
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2DFD8] bg-white px-3 py-1.5 shadow-2xs">
                <svg className="size-3.5 text-[#25D366]" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981z" />
                </svg>
                WhatsApp Automation
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2DFD8] bg-white px-3 py-1.5 shadow-2xs text-neutral-500">
                + Universal Webhooks
              </span>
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
