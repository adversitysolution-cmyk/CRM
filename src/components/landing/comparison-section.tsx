"use client"

import * as React from "react"
import { XCircle, CheckCircle2 } from "lucide-react"

export function ComparisonSection() {
  return (
    <section className="py-14 sm:py-16 border-t border-[#E7E5E0] bg-[#FAF8F5]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-3xl text-center">
          <span className="text-xs font-bold uppercase tracking-wider text-indigo-700">
            Efficiency Comparison
          </span>
          <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-neutral-900 sm:text-4xl">
            Why Teams Move to LeadHub
          </h2>
          <p className="mt-3 text-sm sm:text-base text-neutral-600">
            Compare manual spreadsheet tracking against a centralized, automated lead hub.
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
                <span className="font-bold text-rose-600">—</span>
                <span>Meta Lead Ads sit waiting in Facebook Ads Manager until someone manually downloads CSVs.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="font-bold text-rose-600">—</span>
                <span>Google Forms and website inquiries land in disparate inboxes and get lost or delayed.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="font-bold text-rose-600">—</span>
                <span>Phone numbers corrupted into scientific notation (<code>+1.415E+09</code>) when opened in Excel.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="font-bold text-rose-600">—</span>
                <span>Third-party automation tools break frequently and charge expensive recurring task fees.</span>
              </li>
            </ul>
          </div>

          {/* With LeadHub */}
          <div className="rounded-2xl border border-[#E2DFD8] bg-white p-6 sm:p-7 shadow-xs">
            <div className="flex items-center gap-2 text-neutral-900 text-sm font-bold uppercase tracking-wider">
              <CheckCircle2 className="size-4 text-neutral-900" />
              <span>With LeadHub (Unified Command)</span>
            </div>

            <ul className="mt-5 space-y-3.5 text-xs sm:text-sm text-neutral-800">
              <li className="flex items-start gap-2.5">
                <span className="font-bold text-neutral-900">✓</span>
                <span>Instant real-time capture from Meta, Google Forms, Google Ads, Microsoft Forms, and Webhooks.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="font-bold text-neutral-900">✓</span>
                <span>Automatic field normalization standardizes names, emails, and E.164 phone numbers with zero data loss.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="font-bold text-neutral-900">✓</span>
                <span>Professional Excel export with preserved text formatting, multi-tab summary sheets, and zero corruption.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="font-bold text-neutral-900">✓</span>
                <span>Self-contained, fast, and 100% tenant-isolated with unlimited leads and team access.</span>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </section>
  )
}
