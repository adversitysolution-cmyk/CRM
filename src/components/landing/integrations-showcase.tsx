"use client"

import * as React from "react"
import { Share2, FileSpreadsheet, ClipboardList, Megaphone, Globe, KeyRound, Check } from "lucide-react"

const INTEGRATIONS = [
  {
    name: "Meta Lead Ads",
    subtitle: "Facebook & Instagram",
    description: "Automatic signature-verified webhook with Graph API auto-fetch for ad form submissions.",
    icon: Share2,
    badge: "Graph API",
    setupTime: "2 min setup",
  },
  {
    name: "Google Forms",
    subtitle: "Surveys & Questionnaires",
    description: "Instant response extraction via lightweight Apps Script. Preserves every custom answer.",
    icon: FileSpreadsheet,
    badge: "Apps Script Hook",
    setupTime: "1 min setup",
  },
  {
    name: "Microsoft Forms",
    subtitle: "Office 365 & Enterprise",
    description: "Seamless synchronization via Power Automate HTTP trigger with deep field mapping.",
    icon: ClipboardList,
    badge: "Power Automate",
    setupTime: "2 min setup",
  },
  {
    name: "Google Ads Leads",
    subtitle: "Search & YouTube Campaigns",
    description: "Lead form extension integration protected with Google secret key timing-safe verification.",
    icon: Megaphone,
    badge: "Lead Extensions",
    setupTime: "2 min setup",
  },
  {
    name: "Website Forms",
    subtitle: "WordPress, Webflow & Custom",
    description: "Drop-in JSON, multipart, or urlencoded webhook endpoints with built-in CORS & rate limits.",
    icon: Globe,
    badge: "Universal Webhook",
    setupTime: "30 sec setup",
  },
  {
    name: "REST API & API Keys",
    subtitle: "Developer Pipeline",
    description: "SHA-256 hashed scoped API keys with rate-limited endpoints for programmatic query and export.",
    icon: KeyRound,
    badge: "RESTful v1",
    setupTime: "Instant",
  },
]

export function IntegrationsShowcase() {
  return (
    <section id="integrations" className="py-14 sm:py-16 border-t border-[#E7E5E0] bg-[#FAF8F5]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-3xl text-center">
          <span className="text-xs font-bold uppercase tracking-wider text-indigo-700">
            Native Connectivity
          </span>
          <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-neutral-900 sm:text-4xl">
            Supported Lead Sources
          </h2>
          <p className="mt-3 text-sm sm:text-base text-neutral-600">
            Direct integrations with the platforms you already run campaigns on. No third-party middleware required.
          </p>
        </div>

        {/* Integration Cards Grid */}
        <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {INTEGRATIONS.map((item) => (
            <div
              key={item.name}
              className="rounded-2xl border border-[#E2DFD8] bg-white p-5 shadow-2xs transition-all hover:border-neutral-400 hover:shadow-xs"
            >
              <div className="flex items-start justify-between">
                <div className="flex size-10 items-center justify-center rounded-xl border border-[#E2DFD8] bg-[#FAF8F5] text-neutral-800">
                  <item.icon className="size-5" />
                </div>
                <span className="rounded-md border border-[#E2DFD8] bg-[#F4F1EA] px-2 py-0.5 text-[11px] font-medium text-neutral-700">
                  {item.setupTime}
                </span>
              </div>

              <div className="mt-4">
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-neutral-900">
                    {item.name}
                  </h3>
                  <span className="text-xs text-neutral-500">/ {item.subtitle}</span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-neutral-600">
                  {item.description}
                </p>
              </div>

              <div className="mt-5 pt-3.5 border-t border-[#ECE9E2] flex items-center justify-between text-xs text-neutral-500">
                <span className="font-mono text-[11px] text-neutral-700 font-medium">{item.badge}</span>
                <span className="flex items-center gap-1 text-emerald-800 text-[11px] font-medium">
                  <Check className="size-3 text-emerald-600" /> Supported
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
