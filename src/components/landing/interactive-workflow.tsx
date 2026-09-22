"use client"

import * as React from "react"
import { motion, AnimatePresence } from "framer-motion"
import {
  FileSpreadsheet,
  Download,
  Terminal,
} from "lucide-react"

export function InteractiveWorkflow() {
  const [activeStep, setActiveStep] = React.useState<1 | 2 | 3>(1)
  const [selectedChannel, setSelectedChannel] = React.useState<"meta" | "gforms" | "webhook">("webhook")
  const [testPhone, setTestPhone] = React.useState("(415) 890-2134")

  return (
    <section id="how-it-works" className="py-14 sm:py-16 border-t border-[#E7E5E0] bg-[#FAF8F5]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-3xl text-center">
          <span className="text-xs font-bold uppercase tracking-wider text-indigo-700">
            Interactive SaaS Walkthrough
          </span>
          <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-neutral-900 sm:text-4xl">
            How LeadHub Works in 3 Simple Steps
          </h2>
          <p className="mt-3 text-sm sm:text-base text-neutral-600">
            Click through each phase below to see how LeadHub captures, cleans, and delivers your leads in real time.
          </p>
        </div>

        {/* 3 Step Interactive Navigation Tabs */}
        <div className="mt-10 grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-4xl mx-auto">
          <button
            onClick={() => setActiveStep(1)}
            className={`flex items-center gap-3 rounded-xl border p-4 text-left transition-all cursor-pointer ${
              activeStep === 1
                ? "border-neutral-900 bg-white shadow-sm ring-1 ring-neutral-900"
                : "border-[#E2DFD8] bg-[#F4F1EA] hover:bg-white text-neutral-600"
            }`}
          >
            <div className={`flex size-8 shrink-0 items-center justify-center rounded-lg font-bold text-xs ${
              activeStep === 1 ? "bg-neutral-900 text-white" : "bg-[#E5E2DA] text-neutral-700"
            }`}>
              1
            </div>
            <div>
              <div className="text-sm font-bold text-neutral-900">Connect Channel</div>
              <div className="text-xs text-neutral-500">60-second zero-code webhook</div>
            </div>
          </button>

          <button
            onClick={() => setActiveStep(2)}
            className={`flex items-center gap-3 rounded-xl border p-4 text-left transition-all cursor-pointer ${
              activeStep === 2
                ? "border-neutral-900 bg-white shadow-sm ring-1 ring-neutral-900"
                : "border-[#E2DFD8] bg-[#F4F1EA] hover:bg-white text-neutral-600"
            }`}
          >
            <div className={`flex size-8 shrink-0 items-center justify-center rounded-lg font-bold text-xs ${
              activeStep === 2 ? "bg-neutral-900 text-white" : "bg-[#E5E2DA] text-neutral-700"
            }`}>
              2
            </div>
            <div>
              <div className="text-sm font-bold text-neutral-900">Auto-Normalize</div>
              <div className="text-xs text-neutral-500">Clean phone, name & data</div>
            </div>
          </button>

          <button
            onClick={() => setActiveStep(3)}
            className={`flex items-center gap-3 rounded-xl border p-4 text-left transition-all cursor-pointer ${
              activeStep === 3
                ? "border-neutral-900 bg-white shadow-sm ring-1 ring-neutral-900"
                : "border-[#E2DFD8] bg-[#F4F1EA] hover:bg-white text-neutral-600"
            }`}
          >
            <div className={`flex size-8 shrink-0 items-center justify-center rounded-lg font-bold text-xs ${
              activeStep === 3 ? "bg-neutral-900 text-white" : "bg-[#E5E2DA] text-neutral-700"
            }`}>
              3
            </div>
            <div>
              <div className="text-sm font-bold text-neutral-900">Access & Export</div>
              <div className="text-xs text-neutral-500">Dated Excel & REST API</div>
            </div>
          </button>
        </div>

        {/* Step Content Card */}
        <div className="mt-6 max-w-4xl mx-auto rounded-2xl border border-[#E2DFD8] bg-white p-6 sm:p-8 shadow-sm">
          <AnimatePresence mode="wait">
            {/* Step 1 Content */}
            {activeStep === 1 && (
              <motion.div
                key="step-1"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.25 }}
                className="space-y-6"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-bold text-neutral-900">
                      Step 1: Point your forms to LeadHub
                    </h3>
                    <p className="text-xs sm:text-sm text-neutral-600 mt-1">
                      Choose any channel to generate a dedicated, rate-limited webhook endpoint.
                    </p>
                  </div>

                  {/* Channel picker */}
                  <div className="flex rounded-lg border border-[#E2DFD8] bg-[#FAF8F5] p-1 self-start">
                    <button
                      onClick={() => setSelectedChannel("webhook")}
                      className={`rounded-md px-3 py-1 text-xs font-medium transition-all ${
                        selectedChannel === "webhook" ? "bg-white text-neutral-900 shadow-xs" : "text-neutral-600 hover:text-neutral-900"
                      }`}
                    >
                      Website Form
                    </button>
                    <button
                      onClick={() => setSelectedChannel("gforms")}
                      className={`rounded-md px-3 py-1 text-xs font-medium transition-all ${
                        selectedChannel === "gforms" ? "bg-white text-neutral-900 shadow-xs" : "text-neutral-600 hover:text-neutral-900"
                      }`}
                    >
                      Google Forms
                    </button>
                    <button
                      onClick={() => setSelectedChannel("meta")}
                      className={`rounded-md px-3 py-1 text-xs font-medium transition-all ${
                        selectedChannel === "meta" ? "bg-white text-neutral-900 shadow-xs" : "text-neutral-600 hover:text-neutral-900"
                      }`}
                    >
                      Meta Ads
                    </button>
                  </div>
                </div>

                {/* Dynamic Configuration Box */}
                <div className="rounded-xl border border-[#ECE9E2] bg-[#FAF8F5] p-5">
                  {selectedChannel === "webhook" && (
                    <div className="space-y-3 text-xs">
                      <div className="font-semibold text-neutral-800">Your Generated Webhook Endpoint:</div>
                      <div className="flex items-center gap-2 rounded-lg border border-[#E2DFD8] bg-white p-2.5 font-mono text-xs text-neutral-800">
                        <span className="flex-1 truncate">https://crm.yourdomain.com/api/hooks/lh_src_92k398a</span>
                        <span className="rounded bg-neutral-100 px-2 py-0.5 text-[11px] font-sans font-medium text-neutral-600">Active</span>
                      </div>
                      <p className="text-neutral-500 text-[11px]">
                        Point any HTML form POST, WordPress plugin, or custom fetch() request to this URL. CORS and rate limiting are handled automatically.
                      </p>
                    </div>
                  )}

                  {selectedChannel === "gforms" && (
                    <div className="space-y-3 text-xs">
                      <div className="font-semibold text-neutral-800">Google Apps Script Integration:</div>
                      <div className="rounded-lg border border-[#E2DFD8] bg-white p-3 font-mono text-[11px] text-neutral-700 overflow-x-auto">
{`function onFormSubmit(e) {
  UrlFetchApp.fetch("https://crm.yourdomain.com/api/hooks/lh_src_92k398a", {
    method: "post",
    contentType: "application/json",
    payload: JSON.stringify(e.response.getItemResponses())
  });
}`}
                      </div>
                      <p className="text-neutral-500 text-[11px]">
                        Paste once in your Google Form&apos;s Apps Script editor. Every form submission streams directly to your dashboard.
                      </p>
                    </div>
                  )}

                  {selectedChannel === "meta" && (
                    <div className="space-y-3 text-xs">
                      <div className="font-semibold text-neutral-800">Meta Graph API Webhook:</div>
                      <div className="rounded-lg border border-[#E2DFD8] bg-white p-3 text-neutral-700">
                        <div className="flex items-center justify-between py-1 border-b border-neutral-100">
                          <span className="font-medium">Webhook Subscription:</span>
                          <span className="font-mono text-emerald-700 font-semibold">Subscribed to leadgen</span>
                        </div>
                        <div className="flex items-center justify-between py-1 pt-2">
                          <span className="font-medium">Token Security:</span>
                          <span className="font-mono text-neutral-600">AES-256-GCM Encrypted</span>
                        </div>
                      </div>
                      <p className="text-neutral-500 text-[11px]">
                        Facebook & Instagram leads are fetched through verified Graph API calls instantly upon ad click.
                      </p>
                    </div>
                  )}
                </div>
              </motion.div>
            )}

            {/* Step 2 Content */}
            {activeStep === 2 && (
              <motion.div
                key="step-2"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.25 }}
                className="space-y-6"
              >
                <div>
                  <h3 className="text-lg font-bold text-neutral-900">
                    Step 2: Intelligent Heuristic Field Cleaning
                  </h3>
                  <p className="text-xs sm:text-sm text-neutral-600 mt-1">
                    Forms use different naming schemes. LeadHub standardizes them into unified columns with zero data loss.
                  </p>
                </div>

                {/* Interactive Phone Formatter Tester */}
                <div className="rounded-xl border border-[#ECE9E2] bg-[#FAF8F5] p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <span className="text-xs font-bold text-neutral-800">Test the Normalizer with any sample phone format:</span>
                    <div className="flex gap-2 text-xs">
                      <button
                        onClick={() => setTestPhone("(415) 890-2134")}
                        className="rounded border border-[#D8D5CD] bg-white px-2 py-0.5 text-neutral-700 hover:bg-neutral-50"
                      >
                        USA
                      </button>
                      <button
                        onClick={() => setTestPhone("+91 98201 54321")}
                        className="rounded border border-[#D8D5CD] bg-white px-2 py-0.5 text-neutral-700 hover:bg-neutral-50"
                      >
                        India
                      </button>
                      <button
                        onClick={() => setTestPhone("+44 20 7946 0912")}
                        className="rounded border border-[#D8D5CD] bg-white px-2 py-0.5 text-neutral-700 hover:bg-neutral-50"
                      >
                        UK
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div className="rounded-lg border border-[#E2DFD8] bg-white p-3">
                      <span className="text-[11px] font-bold uppercase text-neutral-500">Inbound Form Input:</span>
                      <div className="mt-2">
                        <input
                          type="text"
                          value={testPhone}
                          onChange={(e) => setTestPhone(e.target.value)}
                          className="w-full rounded border border-[#D8D5CD] px-2.5 py-1.5 font-mono text-xs text-neutral-900 outline-none"
                        />
                      </div>
                      <span className="text-[11px] text-neutral-400 mt-1 block">Type any phone format above to test</span>
                    </div>

                    <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3 flex flex-col justify-between">
                      <span className="text-[11px] font-bold uppercase text-emerald-800">Clean Standardized Result:</span>
                      <div className="mt-2 font-mono text-sm font-bold text-emerald-950">
                        {testPhone.replace(/[^0-9+]/g, "").startsWith("+")
                          ? testPhone.replace(/[^0-9+]/g, "")
                          : `+1${testPhone.replace(/[^0-9]/g, "")}`}
                      </div>
                      <span className="text-[11px] text-emerald-700 mt-1 block">Formatted as text (safe for Excel & WhatsApp dispatch)</span>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}

            {/* Step 3 Content */}
            {activeStep === 3 && (
              <motion.div
                key="step-3"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.25 }}
                className="space-y-6"
              >
                <div>
                  <h3 className="text-lg font-bold text-neutral-900">
                    Step 3: Instant Dashboard, Excel & API
                  </h3>
                  <p className="text-xs sm:text-sm text-neutral-600 mt-1">
                    Every lead is accessible through your secure dashboard, downloadable in 1 click, or queryable via API.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  {/* Excel Box */}
                  <div className="rounded-xl border border-[#ECE9E2] bg-[#FAF8F5] p-5 space-y-3">
                    <div className="flex items-center gap-2 text-sm font-bold text-neutral-900">
                      <FileSpreadsheet className="size-4 text-emerald-700" />
                      <span>Multi-Tab Excel Generation</span>
                    </div>
                    <p className="text-neutral-600 text-xs leading-relaxed">
                      Exports include frozen headers, automated column sizing, clean plain-text phone numbers, and a daily aggregate summary sheet.
                    </p>
                    <div className="pt-2">
                      <span className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-1.5 font-medium text-neutral-800 shadow-2xs">
                        <Download className="size-3.5" />
                        <span>Download .xlsx sample</span>
                      </span>
                    </div>
                  </div>

                  {/* API Box */}
                  <div className="rounded-xl border border-[#ECE9E2] bg-[#FAF8F5] p-5 space-y-3">
                    <div className="flex items-center gap-2 text-sm font-bold text-neutral-900">
                      <Terminal className="size-4 text-indigo-700" />
                      <span>REST API & Webhooks</span>
                    </div>
                    <p className="text-neutral-600 text-xs leading-relaxed">
                      Issue scoped API keys for your sales team, internal CRM sync, or custom workflows with granular date filters.
                    </p>
                    <div className="rounded border border-[#E2DFD8] bg-white p-2 font-mono text-[11px] text-neutral-700">
                      GET /api/v1/leads?format=json
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </section>
  )
}
