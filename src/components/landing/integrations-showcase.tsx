"use client"

import * as React from "react"
import { Globe, KeyRound, Check } from "lucide-react"

const INTEGRATIONS = [
  {
    name: "Instagram & Facebook",
    subtitle: "Meta Lead Ads",
    description: "Automatic webhook subscription with Graph API lead retrieval. New form submissions land in telecaller queues in under 1 second.",
    icon: (
      <svg className="size-5 text-[#1877F2]" viewBox="0 0 24 24" fill="currentColor">
        <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
      </svg>
    ),
    badge: "Meta Graph API",
    setupTime: "Instant Webhook",
  },
  {
    name: "Google Forms & Ads",
    subtitle: "Search & Survey Leads",
    description: "Instant response extraction via lightweight Google Apps Script and Google Ads lead extension webhooks.",
    icon: (
      <svg className="size-5 text-[#4285F4]" viewBox="0 0 24 24" fill="currentColor">
        <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
        <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
        <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
        <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
      </svg>
    ),
    badge: "Apps Script Hook",
    setupTime: "1 min setup",
  },
  {
    name: "Microsoft Forms",
    subtitle: "Enterprise Inquiries",
    description: "Connect MS Forms directly via Power Automate HTTP trigger with automatic question and answer field mapping.",
    icon: (
      <svg className="size-5 text-[#008272]" viewBox="0 0 24 24" fill="currentColor">
        <path d="M11.5 2H2v9.5h9.5V2zm10.5 0h-9.5v9.5H22V2zM11.5 12.5H2V22h9.5v-9.5zm10.5 0h-9.5V22H22v-9.5z" />
      </svg>
    ),
    badge: "Power Automate",
    setupTime: "2 min setup",
  },
  {
    name: "WhatsApp Business",
    subtitle: "Instant Customer Outreach",
    description: "Send post-call quotes, brochures, and follow-ups drafted by AI directly to the customer's WhatsApp in 1 click.",
    icon: (
      <svg className="size-5 text-[#25D366]" viewBox="0 0 24 24" fill="currentColor">
        <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981z" />
      </svg>
    ),
    badge: "AI Messaging",
    setupTime: "Native Click-to-Chat",
  },
  {
    name: "Website Forms & Webhooks",
    subtitle: "WordPress, Webflow & Custom",
    description: "Drop-in universal webhook endpoints supporting JSON, form-data, and urlencoded formats with built-in CORS.",
    icon: <Globe className="size-5 text-neutral-800" />,
    badge: "Universal Webhook",
    setupTime: "30 sec setup",
  },
  {
    name: "Developer REST API",
    subtitle: "Enterprise Pipelines",
    description: "SHA-256 hashed API keys with rate-limited endpoints for programmatic query, sync, and automated export.",
    icon: <KeyRound className="size-5 text-neutral-800" />,
    badge: "RESTful v1",
    setupTime: "Instant API Key",
  },
]

export function IntegrationsShowcase() {
  return (
    <section id="integrations" className="py-14 sm:py-18 border-t border-[#E7E5E0] bg-[#FAF8F5]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-3xl text-center">
          <span className="text-xs font-bold uppercase tracking-wider text-violet-800">
            Native Connectivity
          </span>
          <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-neutral-900 sm:text-4xl">
            Connects Directly to Where You Advertise
          </h2>
          <p className="mt-3 text-sm sm:text-base text-neutral-600">
            Direct integrations with the channels and ad forms you already run campaigns on. No expensive third-party tools needed.
          </p>
        </div>

        {/* Integration Cards Grid */}
        <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {INTEGRATIONS.map((item) => (
            <div
              key={item.name}
              className="rounded-2xl border border-[#E2DFD8] bg-white p-5 shadow-2xs transition-all hover:border-neutral-400 hover:shadow-xs flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between">
                  <div className="flex size-10 items-center justify-center rounded-xl border border-[#E2DFD8] bg-[#FAF8F5]">
                    {item.icon}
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
                  </div>
                  <span className="text-xs text-neutral-500">{item.subtitle}</span>
                  <p className="mt-2 text-xs leading-relaxed text-neutral-600">
                    {item.description}
                  </p>
                </div>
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
