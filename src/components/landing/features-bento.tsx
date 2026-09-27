"use client"

import * as React from "react"
import {
  Sparkles,
  PhoneCall,
  TrendingUp,
  MessageCircle,
  Megaphone,
  BarChart3,
  Flame,
  Trophy,
} from "lucide-react"

export function FeaturesBento() {
  return (
    <section id="features" className="py-14 sm:py-18 border-t border-[#E7E5E0] bg-[#FAF8F5]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-3xl text-center">
          <span className="text-xs font-bold uppercase tracking-wider text-violet-800">
            Feature Highlights
          </span>
          <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-neutral-900 sm:text-4xl">
            Everything Your Sales &amp; Telecalling Team Needs to Win
          </h2>
          <p className="mt-3 text-sm sm:text-base text-neutral-600">
            A purpose-built lead conversion CRM combining automated ingestion, AI call assistance, and executive pipeline controls.
          </p>
        </div>

        {/* Bento Grid */}
        <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* Card 1: Prioritized Telecaller Workspace (Wide 2 cols) */}
          <div className="md:col-span-2 rounded-2xl border border-[#E2DFD8] bg-white p-6 sm:p-7 shadow-2xs">
            <div className="flex items-center gap-3">
              <div className="flex size-9 items-center justify-center rounded-xl bg-neutral-900 text-white">
                <PhoneCall className="size-4.5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-neutral-900">Prioritized Daily Telecaller Queue</h3>
                <span className="text-xs text-neutral-500">Overdue, Due Today, and Fresh Inquiries</span>
              </div>
            </div>
            <p className="mt-2.5 text-xs sm:text-sm text-neutral-600 max-w-xl leading-relaxed">
              Never let telecallers waste time guessing who to call. Leads are categorized into clear priority queues: overdue callbacks first, scheduled reminders for today, and fresh incoming leads with sub-minute response goals.
            </p>

            <div className="mt-5 rounded-xl border border-[#ECE9E2] bg-[#FAF8F5] p-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="rounded-lg border border-red-200 bg-white p-3">
                  <span className="text-[10px] font-bold uppercase text-red-700">Urgent</span>
                  <div className="mt-1 font-bold text-neutral-900">Overdue Follow-ups</div>
                  <div className="mt-1 text-[11px] text-neutral-500">Priority 1 · Immediate Touch</div>
                </div>

                <div className="rounded-lg border border-amber-200 bg-white p-3">
                  <span className="text-[10px] font-bold uppercase text-amber-700">Scheduled</span>
                  <div className="mt-1 font-bold text-neutral-900">Due Today Reminders</div>
                  <div className="mt-1 text-[11px] text-neutral-500">Priority 2 · Exact Time Slots</div>
                </div>

                <div className="rounded-lg border border-blue-200 bg-white p-3">
                  <span className="text-[10px] font-bold uppercase text-blue-700">Inbound</span>
                  <div className="mt-1 font-bold text-neutral-900">Fresh Leads</div>
                  <div className="mt-1 text-[11px] text-neutral-500">Priority 3 · Speed-to-lead</div>
                </div>
              </div>
            </div>
          </div>

          {/* Card 2: Gemini AI Call Scripts */}
          <div className="rounded-2xl border border-[#E2DFD8] bg-white p-6 sm:p-7 shadow-2xs">
            <div className="flex items-center gap-3">
              <div className="flex size-9 items-center justify-center rounded-xl bg-violet-600 text-white">
                <Sparkles className="size-4.5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-neutral-900">Gemini 3.6 AI Scripting</h3>
                <span className="text-xs text-neutral-500">Personalized in seconds</span>
              </div>
            </div>
            <p className="mt-2.5 text-xs sm:text-sm text-neutral-600 leading-relaxed">
              AI analyzes your business description and the customer&apos;s call history to generate tailor-made opening hooks, key talking points, and objection handling before every dial.
            </p>
            <div className="mt-4 rounded-xl border border-violet-100 bg-violet-50/50 p-3 text-xs text-violet-900 font-medium">
              &ldquo;Generates specific rebuttals for price, timing, and competitor objections with 1-click copy.&rdquo;
            </div>
          </div>

          {/* Card 3: 1-Click WhatsApp & Email Follow-ups */}
          <div className="rounded-2xl border border-[#E2DFD8] bg-white p-6 sm:p-7 shadow-2xs">
            <div className="flex items-center gap-3">
              <div className="flex size-9 items-center justify-center rounded-xl bg-emerald-600 text-white">
                <MessageCircle className="size-4.5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-neutral-900">Instant Messaging</h3>
                <span className="text-xs text-neutral-500">WhatsApp &amp; Email Drafts</span>
              </div>
            </div>
            <p className="mt-2.5 text-xs sm:text-sm text-neutral-600 leading-relaxed">
              When a lead asks for details over message, generate a 60-word casual WhatsApp draft or formal email proposal and send it straight from the lead card.
            </p>
          </div>

          {/* Card 4: Visual Sales Pipeline & Maintenance */}
          <div className="rounded-2xl border border-[#E2DFD8] bg-white p-6 sm:p-7 shadow-2xs">
            <div className="flex items-center gap-3">
              <div className="flex size-9 items-center justify-center rounded-xl bg-neutral-900 text-white">
                <TrendingUp className="size-4.5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-neutral-900">7-Stage Visual Pipeline</h3>
                <span className="text-xs text-neutral-500">Full Lead Maintenance</span>
              </div>
            </div>
            <p className="mt-2.5 text-xs sm:text-sm text-neutral-600 leading-relaxed">
              Track leads from New to Converted. Telecallers can edit contact typos inline, post quick notes, and reschedule follow-ups with instant 1-click presets.
            </p>
          </div>

          {/* Card 5: Offer Campaigns & Outbound Sprints */}
          <div className="rounded-2xl border border-[#E2DFD8] bg-white p-6 sm:p-7 shadow-2xs">
            <div className="flex items-center gap-3">
              <div className="flex size-9 items-center justify-center rounded-xl bg-neutral-900 text-white">
                <Megaphone className="size-4.5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-neutral-900">Targeted Campaigns</h3>
                <span className="text-xs text-neutral-500">Focus sprints &amp; promos</span>
              </div>
            </div>
            <p className="mt-2.5 text-xs sm:text-sm text-neutral-600 leading-relaxed">
              Tag leads into dedicated festival offers or product pushes. Monitor called vs. pending counts, conversion percentage, and team leaderboards.
            </p>
          </div>

          {/* Card 6b: Health, Score & SLA Watchdog */}
          <div className="rounded-2xl border border-[#E2DFD8] bg-white p-6 sm:p-7 shadow-2xs">
            <div className="flex items-center gap-3">
              <div className="flex size-9 items-center justify-center rounded-xl bg-red-600 text-white">
                <Flame className="size-4.5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-neutral-900">Health, Score &amp; SLA Watchdog</h3>
                <span className="text-xs text-neutral-500">The queue prioritizes itself</span>
              </div>
            </div>
            <p className="mt-2.5 text-xs sm:text-sm text-neutral-600 leading-relaxed">
              Every lead is tagged Hot, Warm, Cold, or Stale and given a 0–100 score. Leave one untouched past its
              stage&apos;s SLA and the assignee and owner both get notified automatically.
            </p>
          </div>

          {/* Card 6c: Won & Lost, Never Silent */}
          <div className="rounded-2xl border border-[#E2DFD8] bg-white p-6 sm:p-7 shadow-2xs">
            <div className="flex items-center gap-3">
              <div className="flex size-9 items-center justify-center rounded-xl bg-emerald-600 text-white">
                <Trophy className="size-4.5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-neutral-900">Won &amp; Lost, Never Silent</h3>
                <span className="text-xs text-neutral-500">Handoff, reconnect, recycle</span>
              </div>
            </div>
            <p className="mt-2.5 text-xs sm:text-sm text-neutral-600 leading-relaxed">
              A win fires a signed webhook to your other systems and auto-reconnects for repeat business later. A
              loss always records why, then automatically recycles for a second attempt.
            </p>
          </div>

          {/* Card 6: Deep Executive Call Reports (Wide 3 cols) */}
          <div className="md:col-span-3 rounded-2xl border border-[#E2DFD8] bg-white p-6 sm:p-7 shadow-2xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="flex size-9 items-center justify-center rounded-xl bg-neutral-900 text-white">
                  <BarChart3 className="size-4.5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-neutral-900">Executive Call Reports &amp; Team Analytics</h3>
                  <span className="text-xs text-neutral-500">Know exactly what your telecallers are doing every day</span>
                </div>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="rounded-xl border border-[#ECE9E2] bg-[#FAF8F5] p-3.5">
                <span className="text-[10px] font-bold text-neutral-500 uppercase">Dials Per Day</span>
                <p className="text-lg font-extrabold text-neutral-900 mt-1">30-Day Trend</p>
                <p className="text-[11px] text-neutral-500">Track team output</p>
              </div>

              <div className="rounded-xl border border-[#ECE9E2] bg-[#FAF8F5] p-3.5">
                <span className="text-[10px] font-bold text-neutral-500 uppercase">Connection Rate</span>
                <p className="text-lg font-extrabold text-emerald-700 mt-1">Live %</p>
                <p className="text-[11px] text-neutral-500">Connected vs busy/unanswered</p>
              </div>

              <div className="rounded-xl border border-[#ECE9E2] bg-[#FAF8F5] p-3.5">
                <span className="text-[10px] font-bold text-neutral-500 uppercase">Speed to First Call</span>
                <p className="text-lg font-extrabold text-neutral-900 mt-1">Avg Response</p>
                <p className="text-[11px] text-neutral-500">Minutes from form to dial</p>
              </div>

              <div className="rounded-xl border border-[#ECE9E2] bg-[#FAF8F5] p-3.5">
                <span className="text-[10px] font-bold text-neutral-500 uppercase">Conversion Leaderboard</span>
                <p className="text-lg font-extrabold text-neutral-900 mt-1">Per Telecaller</p>
                <p className="text-[11px] text-neutral-500">Reward top closers</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
