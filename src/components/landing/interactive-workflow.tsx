"use client"

import * as React from "react"
import { motion, AnimatePresence } from "framer-motion"
import {
  PhoneCall,
  Sparkles,
  TrendingUp,
  CheckCircle2,
  Zap,
} from "lucide-react"

export function InteractiveWorkflow() {
  const [activeStep, setActiveStep] = React.useState<1 | 2 | 3 | 4>(1)

  return (
    <section id="how-it-works" className="py-14 sm:py-18 border-t border-[#E7E5E0] bg-[#FAF8F5]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-3xl text-center">
          <span className="text-xs font-bold uppercase tracking-wider text-violet-800">
            Speed-To-Lead Engine
          </span>
          <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-neutral-900 sm:text-4xl">
            How LeadHub Turns Inquiries into Paying Customers
          </h2>
          <p className="mt-3 text-sm sm:text-base text-neutral-600">
            From the moment a customer clicks an ad on Instagram to the final deal signed, every step is automated, AI-assisted, and prioritized.
          </p>
        </div>

        {/* 4 Interactive Step Selector Tabs */}
        <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 max-w-5xl mx-auto">
          {/* Step 1 */}
          <button
            type="button"
            onClick={() => setActiveStep(1)}
            className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition-all cursor-pointer ${
              activeStep === 1
                ? "border-neutral-900 bg-white shadow-2xs ring-1 ring-neutral-900"
                : "border-[#E2DFD8] bg-[#F4F1EB] hover:bg-white text-neutral-600"
            }`}
          >
            <div
              className={`flex size-8 shrink-0 items-center justify-center rounded-xl font-bold text-xs ${
                activeStep === 1 ? "bg-neutral-900 text-white" : "bg-[#E5E2DA] text-neutral-700"
              }`}
            >
              1
            </div>
            <div>
              <div className="text-sm font-bold text-neutral-900">Instant Lead Capture</div>
              <div className="text-xs text-neutral-500 mt-0.5">Meta, Google & Forms</div>
            </div>
          </button>

          {/* Step 2 */}
          <button
            type="button"
            onClick={() => setActiveStep(2)}
            className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition-all cursor-pointer ${
              activeStep === 2
                ? "border-neutral-900 bg-white shadow-2xs ring-1 ring-neutral-900"
                : "border-[#E2DFD8] bg-[#F4F1EB] hover:bg-white text-neutral-600"
            }`}
          >
            <div
              className={`flex size-8 shrink-0 items-center justify-center rounded-xl font-bold text-xs ${
                activeStep === 2 ? "bg-neutral-900 text-white" : "bg-[#E5E2DA] text-neutral-700"
              }`}
            >
              2
            </div>
            <div>
              <div className="text-sm font-bold text-neutral-900">Smart Queue Routing</div>
              <div className="text-xs text-neutral-500 mt-0.5">Fair round-robin to team</div>
            </div>
          </button>

          {/* Step 3 */}
          <button
            type="button"
            onClick={() => setActiveStep(3)}
            className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition-all cursor-pointer ${
              activeStep === 3
                ? "border-neutral-900 bg-white shadow-2xs ring-1 ring-neutral-900"
                : "border-[#E2DFD8] bg-[#F4F1EB] hover:bg-white text-neutral-600"
            }`}
          >
            <div
              className={`flex size-8 shrink-0 items-center justify-center rounded-xl font-bold text-xs ${
                activeStep === 3 ? "bg-neutral-900 text-white" : "bg-[#E5E2DA] text-neutral-700"
              }`}
            >
              3
            </div>
            <div>
              <div className="text-sm font-bold text-neutral-900">AI Call Preparation</div>
              <div className="text-xs text-neutral-500 mt-0.5">Personalized pitch & script</div>
            </div>
          </button>

          {/* Step 4 */}
          <button
            type="button"
            onClick={() => setActiveStep(4)}
            className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition-all cursor-pointer ${
              activeStep === 4
                ? "border-neutral-900 bg-white shadow-2xs ring-1 ring-neutral-900"
                : "border-[#E2DFD8] bg-[#F4F1EB] hover:bg-white text-neutral-600"
            }`}
          >
            <div
              className={`flex size-8 shrink-0 items-center justify-center rounded-xl font-bold text-xs ${
                activeStep === 4 ? "bg-neutral-900 text-white" : "bg-[#E5E2DA] text-neutral-700"
              }`}
            >
              4
            </div>
            <div>
              <div className="text-sm font-bold text-neutral-900">Nurture & Close</div>
              <div className="text-xs text-neutral-500 mt-0.5">Pipeline & ROI Analytics</div>
            </div>
          </button>
        </div>

        {/* Step Detail Display */}
        <div className="mt-8 max-w-5xl mx-auto rounded-3xl border border-[#E2DFD8] bg-white p-6 sm:p-8 shadow-xs">
          <AnimatePresence mode="wait">
            {activeStep === 1 && (
              <motion.div
                key="step-1"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
                className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center"
              >
                <div className="lg:col-span-6 space-y-4">
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50/70 px-3 py-1 text-xs font-bold text-indigo-800">
                    <Zap className="size-3.5" />
                    <span>Real-Time Ingestion Engine</span>
                  </div>
                  <h3 className="text-2xl font-extrabold tracking-tight text-neutral-900">
                    Sub-second webhook capture across all your advertising channels.
                  </h3>
                  <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed">
                    Connect your Facebook Ad Account, Instagram Lead Ads, Google Forms, Microsoft Forms, and website forms in 60 seconds. Inbound leads are instantly verified, normalized into clean phone and email columns, and stripped of duplicates.
                  </p>
                  <ul className="space-y-2 text-xs font-semibold text-neutral-700">
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="size-4 text-emerald-600" />
                      <span>Zero lost leads — real-time webhook listener with retry fallbacks.</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="size-4 text-emerald-600" />
                      <span>Deduplication prevents double-calling repeat inquiries.</span>
                    </li>
                  </ul>
                </div>

                <div className="lg:col-span-6 rounded-2xl border border-[#ECE9E2] bg-[#FAF8F5] p-5 space-y-3">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 block">
                    Supported Omnichannel Channels
                  </span>
                  <div className="space-y-2">
                    <div className="rounded-xl border border-[#E2DFD8] bg-white p-3 flex items-center justify-between text-xs">
                      <span className="font-semibold text-neutral-900 flex items-center gap-2">
                        <span className="size-2 rounded-full bg-emerald-500" />
                        Meta Ads (Instagram & Facebook)
                      </span>
                      <span className="font-mono text-[10px] text-neutral-500">Live Graph API</span>
                    </div>
                    <div className="rounded-xl border border-[#E2DFD8] bg-white p-3 flex items-center justify-between text-xs">
                      <span className="font-semibold text-neutral-900 flex items-center gap-2">
                        <span className="size-2 rounded-full bg-emerald-500" />
                        Google Ads & Google Forms
                      </span>
                      <span className="font-mono text-[10px] text-neutral-500">Apps Script Hook</span>
                    </div>
                    <div className="rounded-xl border border-[#E2DFD8] bg-white p-3 flex items-center justify-between text-xs">
                      <span className="font-semibold text-neutral-900 flex items-center gap-2">
                        <span className="size-2 rounded-full bg-emerald-500" />
                        Microsoft Forms & Website Forms
                      </span>
                      <span className="font-mono text-[10px] text-neutral-500">Universal Endpoint</span>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}

            {activeStep === 2 && (
              <motion.div
                key="step-2"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
                className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center"
              >
                <div className="lg:col-span-6 space-y-4">
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50/70 px-3 py-1 text-xs font-bold text-amber-800">
                    <PhoneCall className="size-3.5" />
                    <span>Prioritized Telecaller Dialer Queue</span>
                  </div>
                  <h3 className="text-2xl font-extrabold tracking-tight text-neutral-900">
                    Telecallers dial with clear priority instead of messy spreadsheets.
                  </h3>
                  <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed">
                    Leads are automatically assigned via round-robin to active telecallers. Telecallers open their workspace to see who to call first: Overdue callbacks, Due Today reminders, then fresh uncontacted leads.
                  </p>
                  <ul className="space-y-2 text-xs font-semibold text-neutral-700">
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="size-4 text-emerald-600" />
                      <span>Data Privacy: Masked phone numbers protect customer details.</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="size-4 text-emerald-600" />
                      <span>Full lead maintenance: Edit names, alternate numbers, and internal notes.</span>
                    </li>
                  </ul>
                </div>

                <div className="lg:col-span-6 rounded-2xl border border-[#ECE9E2] bg-[#FAF8F5] p-5 space-y-3">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 block">
                    Daily Telecaller Priority Flow
                  </span>
                  <div className="space-y-2 text-xs">
                    <div className="rounded-xl border border-red-200 bg-red-50/70 p-3 flex items-center justify-between">
                      <span className="font-bold text-red-800">1. Overdue Callbacks</span>
                      <span className="text-[10px] font-semibold text-red-600 uppercase">Immediate Action</span>
                    </div>
                    <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 flex items-center justify-between">
                      <span className="font-bold text-amber-800">2. Due Today Reminders</span>
                      <span className="text-[10px] font-semibold text-amber-600 uppercase">Scheduled Window</span>
                    </div>
                    <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3 flex items-center justify-between">
                      <span className="font-bold text-neutral-900">3. Fresh Uncontacted Leads</span>
                      <span className="text-[10px] font-semibold text-neutral-600 uppercase">Sub-5-Min Dial</span>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}

            {activeStep === 3 && (
              <motion.div
                key="step-3"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
                className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center"
              >
                <div className="lg:col-span-6 space-y-4">
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-violet-200 bg-violet-50/70 px-3 py-1 text-xs font-bold text-violet-800">
                    <Sparkles className="size-3.5" />
                    <span>Gemini AI Pitch Assistant</span>
                  </div>
                  <h3 className="text-2xl font-extrabold tracking-tight text-neutral-900">
                    Never let a telecaller stammer or guess what to say again.
                  </h3>
                  <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed">
                    Before dialing, Gemini AI analyzes your company profile, what services you sell, and previous call notes to generate a tailor-made opening line, high-impact value points, and objection responses in real time.
                  </p>
                  <ul className="space-y-2 text-xs font-semibold text-neutral-700">
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="size-4 text-emerald-600" />
                      <span>One-click copy for objection handling and talking points.</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="size-4 text-emerald-600" />
                      <span>AI WhatsApp & Email follow-up composer for instant post-call quotes.</span>
                    </li>
                  </ul>
                </div>

                <div className="lg:col-span-6 rounded-2xl border border-[#ECE9E2] bg-[#FAF8F5] p-5 space-y-3 font-sans text-xs">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-violet-800 flex items-center gap-1">
                    <Sparkles className="size-3" /> Live Script Breakdown
                  </span>
                  <div className="space-y-2 bg-white rounded-xl border border-[#E2DFD8] p-4 text-neutral-800 leading-relaxed">
                    <p>
                      <strong className="text-neutral-900">Opening:</strong> &ldquo;Hi Michael, calling from ABC Agency regarding your MS Forms enterprise request...&rdquo;
                    </p>
                    <p>
                      <strong className="text-neutral-900">Talking Points:</strong> Clarify current marketing bottleneck &amp; offer a 30-day proof of concept.
                    </p>
                    <p>
                      <strong className="text-neutral-900">Rebuttal (&quot;Price too high&quot;):</strong> Break down cost per acquired customer vs current ad spend.
                    </p>
                  </div>
                </div>
              </motion.div>
            )}

            {activeStep === 4 && (
              <motion.div
                key="step-4"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
                className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center"
              >
                <div className="lg:col-span-6 space-y-4">
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50/70 px-3 py-1 text-xs font-bold text-emerald-800">
                    <TrendingUp className="size-3.5" />
                    <span>Visual Pipeline & ROI Tracking</span>
                  </div>
                  <h3 className="text-2xl font-extrabold tracking-tight text-neutral-900">
                    Track conversion stages and telecaller performance in real time.
                  </h3>
                  <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed">
                    Every call outcome updates your funnel immediately. Log outcomes like <em>Connected</em>, <em>Callback Requested</em>, or <em>Converted</em>. Group leads into special offer campaigns and monitor telecaller leaderboards.
                  </p>
                  <ul className="space-y-2 text-xs font-semibold text-neutral-700">
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="size-4 text-emerald-600" />
                      <span>7-stage visual pipeline: New → Attempted → Contacted → Follow-Up → Converted.</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="size-4 text-emerald-600" />
                      <span>Executive Call Reports: connection rate, dials/day, and first-call response time.</span>
                    </li>
                  </ul>
                </div>

                <div className="lg:col-span-6 rounded-2xl border border-[#ECE9E2] bg-[#FAF8F5] p-5 space-y-3">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 block">
                    Pipeline Stages
                  </span>
                  <div className="grid grid-cols-2 gap-2 text-xs font-bold">
                    <div className="rounded-xl border border-[#E2DFD8] bg-white p-3">
                      <span className="text-[10px] text-neutral-400 block font-normal">Stage 1</span>
                      NEW
                    </div>
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-900">
                      <span className="text-[10px] text-amber-600 block font-normal">Stage 2</span>
                      ATTEMPTED
                    </div>
                    <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-blue-900">
                      <span className="text-[10px] text-blue-600 block font-normal">Stage 3</span>
                      CONTACTED
                    </div>
                    <div className="rounded-xl border border-violet-200 bg-violet-50 p-3 text-violet-900">
                      <span className="text-[10px] text-violet-600 block font-normal">Stage 4</span>
                      FOLLOW UP
                    </div>
                    <div className="col-span-2 rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-emerald-900 text-center">
                      <span className="text-[10px] text-emerald-700 block font-normal">Stage 5 (Closed Won)</span>
                      CONVERTED 🎉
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
