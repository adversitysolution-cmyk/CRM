"use client"

import * as React from "react"
import { motion, AnimatePresence } from "framer-motion"
import {
  Inbox,
  ClipboardCheck,
  Flame,
  Trophy,
  XCircle,
  CheckCircle2,
  ShieldAlert,
  Copy as CopyIcon,
  ArrowRight,
  Check,
  Clock,
} from "lucide-react"

type Stage = 1 | 2 | 3 | 4
type Outcome = "won" | "lost"

const STAGES: { id: Stage; label: string; sub: string; icon: React.ElementType }[] = [
  { id: 1, label: "Captured", sub: "Routed & de-duplicated", icon: Inbox },
  { id: 2, label: "Qualified", sub: "Gate before it moves on", icon: ClipboardCheck },
  { id: 3, label: "Worked", sub: "Scored, prioritized, watched", icon: Flame },
  { id: 4, label: "Outcome", sub: "Won or lost — never dropped", icon: Trophy },
]

export function SmartPipeline() {
  const [stage, setStage] = React.useState<Stage>(1)
  const [outcome, setOutcome] = React.useState<Outcome>("won")
  const [copied, setCopied] = React.useState(false)

  const payload = `{
  "version": 1,
  "event": "lead.converted",
  "data": {
    "leadId": "cmuicdvor00014hui3qkjwmsy",
    "contact": { "name": "Ramesh Kumar", "phone": "+9198…" },
    "value": 800000,
    "currency": "INR",
    "qualification": {
      "serviceInterest": "Website Development",
      "budgetRange": "₹5L–10L",
      "timeline": "Within 1 month",
      "decisionMaker": true
    },
    "latestQuotation": { "number": "Q-0042", "total": 800000 },
    "stageHistory": [ … ]
  }
}`

  function handleCopy() {
    navigator.clipboard.writeText(payload)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <section className="py-14 sm:py-18 border-t border-[#E7E5E0] bg-white">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-3xl text-center">
          <span className="text-xs font-bold uppercase tracking-wider text-violet-800">
            The Intelligence Layer
          </span>
          <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-neutral-900 sm:text-4xl">
            Every Lead Follows the Same Disciplined Path
          </h2>
          <p className="mt-3 text-sm sm:text-base text-neutral-600">
            Not just a kanban board — a pipeline that qualifies, prioritizes, watches for neglect, and never quietly
            loses a deal, won or lost.
          </p>
        </div>

        {/* Flow diagram — 4 stages, connected, with a Won/Lost branch at the end */}
        <div className="mt-10 mx-auto max-w-5xl">
          <div className="flex items-stretch gap-1.5 sm:gap-2">
            {STAGES.map((s, i) => (
              <React.Fragment key={s.id}>
                <button
                  type="button"
                  onClick={() => setStage(s.id)}
                  className={`flex-1 flex flex-col items-center gap-2 rounded-2xl border p-3 sm:p-4 text-center transition-all cursor-pointer ${
                    stage === s.id
                      ? "border-neutral-900 bg-neutral-900 text-white shadow-md"
                      : "border-[#E2DFD8] bg-[#FAF8F5] hover:bg-white text-neutral-700"
                  }`}
                >
                  <s.icon className={`size-5 ${stage === s.id ? "text-white" : "text-neutral-500"}`} />
                  <div>
                    <div className="text-xs sm:text-sm font-bold">{s.label}</div>
                    <div className={`text-[10px] mt-0.5 ${stage === s.id ? "text-white/70" : "text-neutral-500"}`}>
                      {s.sub}
                    </div>
                  </div>
                </button>
                {i < STAGES.length - 1 && (
                  <div className="hidden sm:flex items-center">
                    <ArrowRight className="size-4 text-neutral-300" />
                  </div>
                )}
              </React.Fragment>
            ))}
          </div>

          {/* Always-on guardrails strip */}
          <div className="mt-3 flex flex-wrap justify-center gap-2 text-[11px] font-semibold">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-3 py-1 text-red-700">
              <ShieldAlert className="size-3" /> SLA Watchdog — active at every stage
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-amber-700">
              <CopyIcon className="size-3" /> Duplicate Shield — flags, never blocks
            </span>
          </div>
        </div>

        {/* Detail panel */}
        <div className="mt-8 max-w-5xl mx-auto rounded-3xl border border-[#E2DFD8] bg-[#FAF8F5] p-6 sm:p-8 shadow-xs">
          <AnimatePresence mode="wait">
            {stage === 1 && (
              <motion.div
                key="s1"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
                className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center"
              >
                <div className="lg:col-span-6 space-y-4">
                  <h3 className="text-2xl font-extrabold tracking-tight text-neutral-900">
                    Every lead lands with an owner, on purpose.
                  </h3>
                  <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed">
                    Point a source at a specific telecaller and every new lead from it is assigned the instant it
                    arrives — no admin has to notice and hand it off. If the same phone or email shows up again
                    through a different campaign, it&apos;s flagged against the original, never silently merged or
                    blocked.
                  </p>
                  <ul className="space-y-2 text-xs font-semibold text-neutral-700">
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="size-4 text-emerald-600" />
                      <span>Per-source default assignee — routing without a rules engine to configure.</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="size-4 text-emerald-600" />
                      <span>Duplicate flags point at the most recent still-open match, ignoring closed deals.</span>
                    </li>
                  </ul>
                </div>
                <div className="lg:col-span-6 rounded-2xl border border-[#ECE9E2] bg-white p-5 space-y-3">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 block">
                    Instagram Lead Ads → Auto-assigned
                  </span>
                  <div className="rounded-xl border border-[#E2DFD8] bg-[#FAF8F5] p-3.5 flex items-center justify-between text-xs">
                    <span className="font-semibold text-neutral-900">Priya Sharma · New lead</span>
                    <span className="font-mono text-[10px] text-neutral-500">→ Karthik</span>
                  </div>
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs">
                    <span className="font-bold text-amber-800">Possible duplicate</span>
                    <p className="mt-1 text-amber-700">Same phone as a lead received 3 days ago — flagged, not merged.</p>
                  </div>
                </div>
              </motion.div>
            )}

            {stage === 2 && (
              <motion.div
                key="s2"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
                className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center"
              >
                <div className="lg:col-span-6 space-y-4">
                  <h3 className="text-2xl font-extrabold tracking-tight text-neutral-900">
                    No lead advances on a guess.
                  </h3>
                  <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed">
                    Mark any stage as requiring qualification, and a lead simply can&apos;t move into it until service
                    interest, budget range, timeline, and decision-maker are all on record. It&apos;s not a form
                    telecallers can skip — it&apos;s enforced the same way everywhere a lead can change stage.
                  </p>
                  <ul className="space-y-2 text-xs font-semibold text-neutral-700">
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="size-4 text-emerald-600" />
                      <span>Configurable per stage — gate only where it matters to you.</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="size-4 text-emerald-600" />
                      <span>Everything captured here flows straight into the conversion handoff later.</span>
                    </li>
                  </ul>
                </div>
                <div className="lg:col-span-6 rounded-2xl border border-[#ECE9E2] bg-white p-5 space-y-3">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-violet-800 flex items-center gap-1">
                    <ClipboardCheck className="size-3" /> Qualification — required for this stage
                  </span>
                  <div className="space-y-2 text-xs">
                    <Field label="Service interest" value="Website Development" />
                    <Field label="Budget range" value="₹5L – 10L" />
                    <Field label="Timeline" value="Within 1 month" />
                    <Field label="Decision maker?" value="Yes" />
                  </div>
                  <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-[11px] font-semibold text-emerald-800">
                    Complete — this lead can now move forward.
                  </div>
                </div>
              </motion.div>
            )}

            {stage === 3 && (
              <motion.div
                key="s3"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
                className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center"
              >
                <div className="lg:col-span-6 space-y-4">
                  <h3 className="text-2xl font-extrabold tracking-tight text-neutral-900">
                    Telecallers always know who to call next.
                  </h3>
                  <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed">
                    Every lead is auto-tagged Hot, Warm, Cold, or Stale from contact recency and time in stage, plus a
                    0–100 score blending source quality, deal size, and qualification — the queue sorts itself. And a
                    call can&apos;t be logged without a next step: a follow-up date, or an explicit reason there isn&apos;t
                    one.
                  </p>
                  <ul className="space-y-2 text-xs font-semibold text-neutral-700">
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="size-4 text-emerald-600" />
                      <span>Stale leads surface themselves instead of quietly rotting in a stage.</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="size-4 text-emerald-600" />
                      <span>SLA breaches page the assignee and the owner — nothing sits forgotten.</span>
                    </li>
                  </ul>
                </div>
                <div className="lg:col-span-6 rounded-2xl border border-[#ECE9E2] bg-white p-5 space-y-2.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 block">
                    Telecaller Queue — auto-sorted
                  </span>
                  <QueueRow name="Ananya Rao" health="HOT" score={91} />
                  <QueueRow name="Vikram Singh" health="STALE" score={38} note="SLA breached" />
                  <QueueRow name="Fatima Sheikh" health="WARM" score={64} />
                </div>
              </motion.div>
            )}

            {stage === 4 && (
              <motion.div
                key="s4"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
              >
                <div className="flex justify-center mb-6">
                  <div className="inline-flex rounded-xl border border-[#E2DFD8] bg-white p-1">
                    <button
                      type="button"
                      onClick={() => setOutcome("won")}
                      className={`flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold transition-colors cursor-pointer ${
                        outcome === "won" ? "bg-emerald-600 text-white" : "text-neutral-500 hover:text-neutral-800"
                      }`}
                    >
                      <Trophy className="size-3.5" /> Won
                    </button>
                    <button
                      type="button"
                      onClick={() => setOutcome("lost")}
                      className={`flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold transition-colors cursor-pointer ${
                        outcome === "lost" ? "bg-neutral-800 text-white" : "text-neutral-500 hover:text-neutral-800"
                      }`}
                    >
                      <XCircle className="size-3.5" /> Lost
                    </button>
                  </div>
                </div>

                <AnimatePresence mode="wait">
                  {outcome === "won" ? (
                    <motion.div
                      key="won"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.15 }}
                      className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center"
                    >
                      <div className="lg:col-span-6 space-y-4">
                        <h3 className="text-2xl font-extrabold tracking-tight text-neutral-900">
                          Winning the deal doesn&apos;t end the relationship.
                        </h3>
                        <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed">
                          The moment a lead is marked won, a signed <code className="text-[11px] bg-neutral-100 px-1 py-0.5 rounded">lead.converted</code> webhook
                          fires to your onboarding or billing system with everything it needs — no follow-up API call
                          required. Then, automatically, after a period you set, the customer re-enters the pipeline
                          for repeat business, with full context on what they bought.
                        </p>
                        <ul className="space-y-2 text-xs font-semibold text-neutral-700">
                          <li className="flex items-center gap-2">
                            <CheckCircle2 className="size-4 text-emerald-600" />
                            <span>HMAC-signed, versioned, retried on failure — this is production infrastructure.</span>
                          </li>
                          <li className="flex items-center gap-2">
                            <Clock className="size-4 text-emerald-600" />
                            <span>Reconnect timing is a plain org setting, not a fixed default.</span>
                          </li>
                        </ul>
                      </div>
                      <div className="lg:col-span-6 rounded-2xl border border-neutral-800 bg-neutral-950 p-4 sm:p-5 text-[11px] font-mono text-neutral-200 leading-relaxed relative">
                        <button
                          type="button"
                          onClick={handleCopy}
                          className="absolute top-3 right-3 flex items-center gap-1 rounded-md bg-neutral-800 px-2 py-1 text-[10px] text-neutral-300 hover:bg-neutral-700 cursor-pointer"
                        >
                          {copied ? <Check className="size-3" /> : <CopyIcon className="size-3" />}
                          {copied ? "Copied" : "Copy"}
                        </button>
                        <pre className="whitespace-pre-wrap pr-14">{payload}</pre>
                      </div>
                    </motion.div>
                  ) : (
                    <motion.div
                      key="lost"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.15 }}
                      className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center"
                    >
                      <div className="lg:col-span-6 space-y-4">
                        <h3 className="text-2xl font-extrabold tracking-tight text-neutral-900">
                          A lost lead isn&apos;t a dead lead.
                        </h3>
                        <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed">
                          Marking a lead lost always requires a reason — Budget, Timing, Competitor, Unresponsive,
                          Not Qualified, or Other — enforced whether it happens from a call log or a kanban drag.
                          Then, automatically, after a period you set, it re-enters the pipeline for a second
                          attempt, with that original reason right there for context.
                        </p>
                        <ul className="space-y-2 text-xs font-semibold text-neutral-700">
                          <li className="flex items-center gap-2">
                            <CheckCircle2 className="size-4 text-emerald-600" />
                            <span>&ldquo;Lost&rdquo; becomes a real, reportable reason — not a silent status change.</span>
                          </li>
                          <li className="flex items-center gap-2">
                            <Clock className="size-4 text-emerald-600" />
                            <span>Recycled leads land back with context, not as a cold, unfamiliar number.</span>
                          </li>
                        </ul>
                      </div>
                      <div className="lg:col-span-6 rounded-2xl border border-[#ECE9E2] bg-white p-5 space-y-3">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 block">
                          Why was this lead lost?
                        </span>
                        <div className="grid grid-cols-2 gap-2 text-xs">
                          {["Budget", "Bad timing", "Competitor", "Unresponsive"].map((r, idx) => (
                            <div
                              key={r}
                              className={`rounded-lg border px-3 py-2 font-semibold text-center ${
                                idx === 0
                                  ? "border-neutral-900 bg-neutral-900 text-white"
                                  : "border-[#E2DFD8] bg-[#FAF8F5] text-neutral-600"
                              }`}
                            >
                              {r}
                            </div>
                          ))}
                        </div>
                        <div className="rounded-lg bg-[#FAF8F5] border border-[#ECE9E2] px-3 py-2.5 text-[11px] text-neutral-600">
                          Automatically re-enters the pipeline in <span className="font-bold text-neutral-900">30 days</span> for a second attempt.
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </section>
  )
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between rounded-lg border border-[#E2DFD8] bg-[#FAF8F5] px-3 py-2">
      <span className="text-neutral-500">{label}</span>
      <span className="font-bold text-neutral-900">{value}</span>
    </div>
  )
}

const HEALTH_STYLE: Record<string, string> = {
  HOT: "border-red-200 bg-red-50 text-red-700",
  WARM: "border-amber-200 bg-amber-50 text-amber-700",
  COLD: "border-blue-200 bg-blue-50 text-blue-700",
  STALE: "border-neutral-300 bg-neutral-100 text-neutral-600",
}

function QueueRow({ name, health, score, note }: { name: string; health: string; score: number; note?: string }) {
  return (
    <div className="rounded-xl border border-[#E2DFD8] bg-[#FAF8F5] p-3 flex items-center justify-between gap-2 text-xs">
      <div className="min-w-0">
        <div className="font-bold text-neutral-900 truncate">{name}</div>
        {note && <div className="text-[10px] font-semibold text-red-600 mt-0.5">{note}</div>}
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-bold ${HEALTH_STYLE[health]}`}>
          {health}
        </span>
        <span className="font-mono text-[11px] font-bold text-neutral-700">{score}</span>
      </div>
    </div>
  )
}
