"use client"

import * as React from "react"
import { XCircle, CheckCircle2 } from "lucide-react"

export function ComparisonSection() {
  return (
    <section id="comparison" className="py-14 sm:py-18 border-t border-[#E7E5E0] bg-[#FAF8F5]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-3xl text-center">
          <span className="text-xs font-bold uppercase tracking-wider text-violet-800">
            Efficiency Comparison
          </span>
          <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-neutral-900 sm:text-4xl">
            Why High-Growth Sales Teams Choose LeadHub
          </h2>
          <p className="mt-3 text-sm sm:text-base text-neutral-600">
            Compare manual spreadsheet chaos against an AI-powered, prioritized telecalling CRM.
          </p>
        </div>

        {/* Comparison Grid */}
        <div className="mt-10 grid grid-cols-1 md:grid-cols-2 gap-6 max-w-5xl mx-auto">
          {/* Before */}
          <div className="rounded-2xl border border-rose-200 bg-rose-50/40 p-6 sm:p-7">
            <div className="flex items-center gap-2 text-rose-800 text-sm font-bold uppercase tracking-wider">
              <XCircle className="size-4 text-rose-600" />
              <span>Without LeadHub (Spreadsheet Chaos)</span>
            </div>

            <ul className="mt-5 space-y-3.5 text-xs sm:text-sm text-neutral-700">
              <li className="flex items-start gap-2.5">
                <span className="font-bold text-rose-600 shrink-0">—</span>
                <span>Meta and web form leads wait hours in ad managers or emails until someone manually downloads a CSV.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="font-bold text-rose-600 shrink-0">—</span>
                <span>Telecallers dial randomly without knowing who was promised a callback today or who is overdue.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="font-bold text-rose-600 shrink-0">—</span>
                <span>Telecallers guess what to say on the phone and fail to counter common customer objections.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="font-bold text-rose-600 shrink-0">—</span>
                <span>Follow-up messages are typed manually from personal phones with no tracking or record.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="font-bold text-rose-600 shrink-0">—</span>
                <span>Management has zero visibility into daily dials, connection rates, or who is actually closing deals.</span>
              </li>
            </ul>
          </div>

          {/* With LeadHub */}
          <div className="rounded-2xl border border-[#E2DFD8] bg-white p-6 sm:p-7 shadow-xs">
            <div className="flex items-center gap-2 text-neutral-900 text-sm font-bold uppercase tracking-wider">
              <CheckCircle2 className="size-4 text-neutral-900" />
              <span>With LeadHub (AI-Powered Command)</span>
            </div>

            <ul className="mt-5 space-y-3.5 text-xs sm:text-sm text-neutral-800">
              <li className="flex items-start gap-2.5">
                <span className="font-bold text-neutral-900 shrink-0">✓</span>
                <span>Sub-second lead streaming from Meta (Instagram &amp; Facebook), Google, and forms into active queues.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="font-bold text-neutral-900 shrink-0">✓</span>
                <span>Prioritized daily queue: Overdue callbacks first, scheduled reminders for today, and fresh inquiries.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="font-bold text-neutral-900 shrink-0">✓</span>
                <span>Instant Gemini AI call scripts tailored to your company description and customer notes with objection handling.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="font-bold text-neutral-900 shrink-0">✓</span>
                <span>1-click WhatsApp and Email AI drafts sent straight from the lead card immediately after calls.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="font-bold text-neutral-900 shrink-0">✓</span>
                <span>Live executive call reports: daily dials, connection rate %, response times, and conversion leaderboards.</span>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </section>
  )
}
