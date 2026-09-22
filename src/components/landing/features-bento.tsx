"use client"

import * as React from "react"
import {
  Sparkles,
  FileSpreadsheet,
  ShieldCheck,
  Database,
  CheckCircle2,
  Lock,
} from "lucide-react"

export function FeaturesBento() {
  return (
    <section id="features" className="py-14 sm:py-16 border-t border-[#E7E5E0] bg-[#FAF8F5]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-3xl text-center">
          <span className="text-xs font-bold uppercase tracking-wider text-indigo-700">
            Core Architecture
          </span>
          <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-neutral-900 sm:text-4xl">
            Engineered for High-Volume Reliability
          </h2>
          <p className="mt-3 text-sm sm:text-base text-neutral-600">
            Everything you need to capture, clean, and protect your leads with enterprise security.
          </p>
        </div>

        {/* Bento Grid */}
        <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* Card 1: Smart Normalization (Wide 2 cols) */}
          <div className="md:col-span-2 rounded-2xl border border-[#E2DFD8] bg-white p-6 sm:p-7 shadow-2xs">
            <div className="flex items-center gap-3">
              <div className="flex size-9 items-center justify-center rounded-xl bg-neutral-900 text-white">
                <Sparkles className="size-4.5" />
              </div>
              <h3 className="text-lg font-bold text-neutral-900">Intelligent Field Normalization</h3>
            </div>
            <p className="mt-2.5 text-xs sm:text-sm text-neutral-600 max-w-xl leading-relaxed">
              Every form vendor uses different keys: <code>phone_num</code>, <code>Mobile</code>, <code>contact_phone</code>. LeadHub automatically extracts verified contact details into clean columns while preserving all survey questionnaire answers.
            </p>

            {/* Normalizer Diagram */}
            <div className="mt-5 rounded-xl border border-[#ECE9E2] bg-[#FAF8F5] p-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="rounded-lg border border-[#E2DFD8] bg-white p-3">
                  <span className="text-[10px] font-bold uppercase text-neutral-500">Unclean Input</span>
                  <div className="mt-1 font-mono text-neutral-800 font-semibold truncate">
                    &ldquo;+1 (415) 555-0199&rdquo;
                  </div>
                  <div className="mt-1 text-[11px] text-neutral-500">Disparate format</div>
                </div>

                <div className="rounded-lg border border-neutral-300 bg-white p-3 flex flex-col justify-center items-center text-center">
                  <span className="text-[10px] font-bold text-neutral-900 uppercase">Heuristic Normalizer</span>
                  <div className="mt-1 text-xs text-neutral-800 font-semibold">Standard E.164 Clean</div>
                  <span className="text-[10px] text-neutral-500">Instant</span>
                </div>

                <div className="rounded-lg border border-emerald-300 bg-emerald-50/60 p-3">
                  <span className="text-[10px] font-bold uppercase text-emerald-800">Clean Output</span>
                  <div className="mt-1 font-mono text-emerald-950 font-bold truncate">
                    +14155550199
                  </div>
                  <div className="mt-1 text-[11px] text-emerald-700">Text-safe format</div>
                </div>
              </div>
            </div>
          </div>

          {/* Card 2: 1-Click Excel Engine */}
          <div className="rounded-2xl border border-[#E2DFD8] bg-white p-6 sm:p-7 shadow-2xs">
            <div className="flex items-center gap-3">
              <div className="flex size-9 items-center justify-center rounded-xl bg-neutral-900 text-white">
                <FileSpreadsheet className="size-4.5" />
              </div>
              <h3 className="text-lg font-bold text-neutral-900">Native Excel Engine</h3>
            </div>
            <p className="mt-2.5 text-xs sm:text-sm text-neutral-600 leading-relaxed">
              Generate formatted OpenXML <code className="text-neutral-900 font-mono">.xlsx</code> or <code className="text-neutral-900 font-mono">.csv</code> files anytime in 1 click.
            </p>
            <ul className="mt-4 space-y-2 text-xs text-neutral-700">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="size-3.5 text-neutral-900 shrink-0" />
                <span>Zero scientific notation phone errors</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="size-3.5 text-neutral-900 shrink-0" />
                <span>Frozen headers & auto-filtering</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="size-3.5 text-neutral-900 shrink-0" />
                <span>Daily aggregate summary sheet</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="size-3.5 text-neutral-900 shrink-0" />
                <span>Timezone-aware timestamps</span>
              </li>
            </ul>
          </div>

          {/* Card 3: Multi-Tenant Isolation */}
          <div className="rounded-2xl border border-[#E2DFD8] bg-white p-6 sm:p-7 shadow-2xs">
            <div className="flex items-center gap-3">
              <div className="flex size-9 items-center justify-center rounded-xl bg-neutral-900 text-white">
                <ShieldCheck className="size-4.5" />
              </div>
              <h3 className="text-lg font-bold text-neutral-900">Tenant Isolation</h3>
            </div>
            <p className="mt-2.5 text-xs sm:text-sm text-neutral-600 leading-relaxed">
              Every database query enforces organization boundaries. Your client data is strictly segregated.
            </p>
            <div className="mt-4 rounded-xl border border-[#ECE9E2] bg-[#FAF8F5] p-3 font-mono text-[11px] text-neutral-700">
              <div>{"// Enforced on every query:"}</div>
              <div className="text-neutral-900 font-semibold mt-1">WHERE organizationId = session.orgId</div>
            </div>
          </div>

          {/* Card 4: Cryptography & Security */}
          <div className="rounded-2xl border border-[#E2DFD8] bg-white p-6 sm:p-7 shadow-2xs">
            <div className="flex items-center gap-3">
              <div className="flex size-9 items-center justify-center rounded-xl bg-neutral-900 text-white">
                <Lock className="size-4.5" />
              </div>
              <h3 className="text-lg font-bold text-neutral-900">Data Encryption</h3>
            </div>
            <p className="mt-2.5 text-xs sm:text-sm text-neutral-600 leading-relaxed">
              Meta access tokens are encrypted with <strong className="text-neutral-900">AES-256-GCM</strong>. Passwords use memory-hard <strong className="text-neutral-900">scrypt</strong> hashing, not vulnerable JWTs.
            </p>
            <div className="mt-4 text-xs font-semibold text-neutral-800">
              AES-256-GCM + Scrypt + SHA-256
            </div>
          </div>

          {/* Card 5: Automated Backups & DevOps */}
          <div className="rounded-2xl border border-[#E2DFD8] bg-white p-6 sm:p-7 shadow-2xs">
            <div className="flex items-center gap-3">
              <div className="flex size-9 items-center justify-center rounded-xl bg-neutral-900 text-white">
                <Database className="size-4.5" />
              </div>
              <h3 className="text-lg font-bold text-neutral-900">Automated Backups</h3>
            </div>
            <p className="mt-2.5 text-xs sm:text-sm text-neutral-600 leading-relaxed">
              Containerized daily pg_dump retention schedule with 14 daily, 8 weekly, and 6 monthly recovery points.
            </p>
            <div className="mt-4 flex items-center justify-between text-xs text-neutral-600">
              <span>Automated Daily Schedule</span>
              <span className="font-semibold text-neutral-900">Zero Downtime</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
