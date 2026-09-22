"use client"

import * as React from "react"
import { motion, AnimatePresence } from "framer-motion"
import {
  PhoneCall,
  Sparkles,
  Activity,
  Clock,
  AlertCircle,
  MessageCircle,
  Mail,
  Play,
  Copy,
  Check,
  User,
} from "lucide-react"

type MockQueueLead = {
  id: string
  name: string
  phone: string
  source: string
  sourceType: "META" | "GOOGLE" | "WEB"
  stage: "NEW" | "FOLLOW_UP" | "CONTACTED"
  statusBadge: string
  statusType: "overdue" | "today" | "fresh"
  assignee: string
}

const QUEUE_LEADS: MockQueueLead[] = [
  {
    id: "q-1",
    name: "Elena Vance",
    phone: "+1 (415) ••• ••34",
    source: "Instagram Story Ad",
    sourceType: "META",
    stage: "FOLLOW_UP",
    statusBadge: "Overdue by 1h",
    statusType: "overdue",
    assignee: "Sarah K.",
  },
  {
    id: "q-2",
    name: "Marcus Sterling",
    phone: "+1 (212) ••• ••99",
    source: "Facebook Lead Form",
    sourceType: "META",
    stage: "FOLLOW_UP",
    statusBadge: "Due Today · 3:00 PM",
    statusType: "today",
    assignee: "David M.",
  },
  {
    id: "q-3",
    name: "Sarah Jenkins",
    phone: "+44 20 •••• 0912",
    source: "Pricing Page Webhook",
    sourceType: "WEB",
    stage: "NEW",
    statusBadge: "Arrived 2m ago",
    statusType: "fresh",
    assignee: "Sarah K.",
  },
  {
    id: "q-4",
    name: "Rajesh Patel",
    phone: "+91 982•• •••21",
    source: "Google Ads Extension",
    sourceType: "GOOGLE",
    stage: "NEW",
    statusBadge: "Arrived 8m ago",
    statusType: "fresh",
    assignee: "David M.",
  },
]

export function HeroPreview() {
  const [activeTab, setActiveTab] = React.useState<"queue" | "ai_script" | "feed">("queue")
  const [copied, setCopied] = React.useState(false)
  const [isSimulating, setIsSimulating] = React.useState(false)

  const handleCopy = () => {
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="relative mx-auto w-full max-w-5xl">
      {/* Main Window Card */}
      <div className="relative overflow-hidden rounded-2xl border border-[#E2DFD8] bg-white shadow-[0_16px_50px_rgba(0,0,0,0.06)]">
        {/* Top Control Bar */}
        <div className="flex flex-wrap items-center justify-between border-b border-[#ECE9E2] px-4 py-3 bg-[#FAF8F5]">
          <div className="flex items-center gap-2">
            <span className="flex size-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-xs font-semibold text-neutral-800">
              LeadHub Workspace Live View
            </span>
          </div>

          {/* Interactive Mode Switcher */}
          <div className="flex items-center rounded-xl border border-[#E2DFD8] bg-[#F0EDE6] p-0.5">
            <button
              onClick={() => setActiveTab("queue")}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold transition-all ${
                activeTab === "queue"
                  ? "bg-white text-neutral-900 shadow-2xs"
                  : "text-neutral-600 hover:text-neutral-900"
              }`}
            >
              <PhoneCall className="size-3.5 text-neutral-700" />
              <span>Telecaller Queue</span>
            </button>

            <button
              onClick={() => setActiveTab("ai_script")}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold transition-all ${
                activeTab === "ai_script"
                  ? "bg-white text-neutral-900 shadow-2xs"
                  : "text-neutral-600 hover:text-neutral-900"
              }`}
            >
              <Sparkles className="size-3.5 text-violet-600" />
              <span>Gemini AI Script</span>
            </button>

            <button
              onClick={() => setActiveTab("feed")}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold transition-all ${
                activeTab === "feed"
                  ? "bg-white text-neutral-900 shadow-2xs"
                  : "text-neutral-600 hover:text-neutral-900"
              }`}
            >
              <Activity className="size-3.5 text-neutral-700" />
              <span>Live Ingestion</span>
            </button>
          </div>
        </div>

        {/* Tab 1: Telecaller Queue */}
        {activeTab === "queue" && (
          <div className="p-4 sm:p-6 space-y-4 bg-white">
            {/* Quick Metrics */}
            <div className="grid grid-cols-4 gap-2.5">
              <div className="rounded-xl border border-red-200 bg-red-50/40 p-3">
                <span className="text-[10px] font-bold uppercase text-red-700">Overdue</span>
                <p className="text-xl font-extrabold text-red-600 mt-0.5">3</p>
              </div>
              <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-3">
                <span className="text-[10px] font-bold uppercase text-amber-800">Due Today</span>
                <p className="text-xl font-extrabold text-amber-700 mt-0.5">8</p>
              </div>
              <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-3">
                <span className="text-[10px] font-bold uppercase text-blue-700">New Leads</span>
                <p className="text-xl font-extrabold text-neutral-900 mt-0.5">14</p>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3">
                <span className="text-[10px] font-bold uppercase text-emerald-800">Converted</span>
                <p className="text-xl font-extrabold text-emerald-700 mt-0.5">22</p>
              </div>
            </div>

            {/* Leads Table */}
            <div className="overflow-hidden rounded-xl border border-[#ECE9E2]">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF8F5] border-b border-[#ECE9E2] text-[11px] font-bold text-neutral-600 uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-2.5">Lead Name</th>
                    <th className="px-4 py-2.5">Contact Number</th>
                    <th className="px-4 py-2.5">Channel</th>
                    <th className="px-4 py-2.5">Follow-up Schedule</th>
                    <th className="px-4 py-2.5 text-right">Quick Dial</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECE9E2]">
                  {QUEUE_LEADS.map((lead) => (
                    <tr key={lead.id} className="hover:bg-[#FAF8F5]/80 transition-colors">
                      <td className="px-4 py-3 font-semibold text-neutral-900">
                        {lead.name}
                        <span className="block text-[10px] text-neutral-400 font-normal">
                          Assigned to {lead.assignee}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-neutral-600">{lead.phone}</td>
                      <td className="px-4 py-3">
                        <span className="rounded-md border border-[#ECE9E2] bg-[#FAF8F5] px-2 py-0.5 text-[10px] font-semibold text-neutral-700">
                          {lead.source}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                            lead.statusType === "overdue"
                              ? "border border-red-200 bg-red-50 text-red-700"
                              : lead.statusType === "today"
                                ? "border border-amber-200 bg-amber-50 text-amber-800"
                                : "border border-violet-200 bg-violet-50 text-violet-700"
                          }`}
                        >
                          {lead.statusType === "overdue" ? (
                            <AlertCircle className="size-2.5" />
                          ) : (
                            <Clock className="size-2.5" />
                          )}
                          {lead.statusBadge}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          className="rounded-lg bg-neutral-900 px-3 py-1 text-[11px] font-semibold text-white hover:bg-neutral-800 transition-colors inline-flex items-center gap-1 shadow-2xs"
                        >
                          <PhoneCall className="size-3" />
                          <span>Call</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tab 2: AI Call Script & Dialer */}
        {activeTab === "ai_script" && (
          <div className="p-4 sm:p-6 bg-white grid grid-cols-1 md:grid-cols-5 gap-5">
            {/* Left 3 cols: AI Script */}
            <div className="md:col-span-3 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-neutral-900 flex items-center gap-1.5">
                  <Sparkles className="size-4 text-violet-600" />
                  Gemini Generated Call Script (Elena Vance)
                </span>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="rounded-lg border border-[#D8D5CD] bg-white px-2 py-1 text-[10px] font-semibold text-neutral-700 hover:bg-[#F4F1EB] inline-flex items-center gap-1 shadow-2xs"
                >
                  {copied ? <Check className="size-3 text-emerald-600" /> : <Copy className="size-3" />}
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>

              <div className="rounded-xl border border-[#ECE9E2] bg-[#FAF8F5] p-4 text-xs space-y-2.5 text-neutral-800 leading-relaxed font-sans">
                <div>
                  <span className="font-bold text-neutral-900 block text-[11px] uppercase tracking-wider text-violet-800">
                    1. Opening Line
                  </span>
                  &ldquo;Hi Elena, this is Sarah from ABC Agency. I noticed you requested info on our Instagram Growth Package — do you have 2 minutes to talk?&rdquo;
                </div>
                <div>
                  <span className="font-bold text-neutral-900 block text-[11px] uppercase tracking-wider text-violet-800">
                    2. Key Talking Points
                  </span>
                  • Confirm current follower & ad budget goals.<br />
                  • Mention how we scaled similar e-commerce brands by 3.2x.<br />
                  • Offer a complimentary growth audit.
                </div>
                <div>
                  <span className="font-bold text-neutral-900 block text-[11px] uppercase tracking-wider text-violet-800">
                    3. Likely Objection Rebuttal
                  </span>
                  <em>&ldquo;Just exploring options right now&rdquo;</em> → &ldquo;Completely understand. Let me WhatsApp you our 1-page case study so you can review at your convenience.&rdquo;
                </div>
              </div>
            </div>

            {/* Right 2 cols: Quick Actions & Outcomes */}
            <div className="md:col-span-2 space-y-3 border-t md:border-t-0 md:border-l border-[#ECE9E2] pt-4 md:pt-0 md:pl-5">
              <span className="text-xs font-bold text-neutral-900 block">
                Post-Call 1-Click Follow-Up
              </span>

              <div className="space-y-2">
                <button
                  type="button"
                  className="w-full rounded-xl border border-[#D8D5CD] bg-white p-2.5 text-left text-xs font-semibold text-neutral-800 hover:bg-[#FAF8F5] flex items-center justify-between shadow-2xs transition-colors"
                >
                  <span className="flex items-center gap-1.5">
                    <MessageCircle className="size-4 text-emerald-600" />
                    <span>Send WhatsApp AI Draft</span>
                  </span>
                  <span className="text-[10px] text-neutral-400">1-click</span>
                </button>

                <button
                  type="button"
                  className="w-full rounded-xl border border-[#D8D5CD] bg-white p-2.5 text-left text-xs font-semibold text-neutral-800 hover:bg-[#FAF8F5] flex items-center justify-between shadow-2xs transition-colors"
                >
                  <span className="flex items-center gap-1.5">
                    <Mail className="size-4 text-blue-600" />
                    <span>Send Formal Email Pitch</span>
                  </span>
                  <span className="text-[10px] text-neutral-400">SMTP</span>
                </button>
              </div>

              <div className="pt-2">
                <span className="text-[11px] font-semibold text-neutral-500 block mb-1.5">
                  Update Lead Stage
                </span>
                <div className="grid grid-cols-2 gap-1.5 text-xs font-semibold">
                  <span className="rounded-lg border border-violet-200 bg-violet-50 text-violet-800 p-2 text-center">
                    Follow-Up Set
                  </span>
                  <span className="rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 p-2 text-center">
                    Mark Converted
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Tab 3: Live Ingestion Feed */}
        {activeTab === "feed" && (
          <div className="p-4 sm:p-6 bg-white space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-neutral-900">Real-Time Inbound Stream</span>
                <p className="text-[11px] text-neutral-500">
                  Sub-second webhook & Graph API captures with auto round-robin assignment.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsSimulating(true)
                  setTimeout(() => setIsSimulating(false), 900)
                }}
                className="rounded-xl bg-neutral-900 text-white px-3 py-1.5 text-xs font-semibold hover:bg-neutral-800 transition-colors inline-flex items-center gap-1 shadow-2xs"
              >
                <Play className="size-3" />
                <span>Simulate Inbound Lead</span>
              </button>
            </div>

            <div className="space-y-2">
              <AnimatePresence>
                {isSimulating && (
                  <motion.div
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="rounded-xl border border-emerald-300 bg-emerald-50/70 p-3 flex items-center justify-between text-xs"
                  >
                    <span className="font-semibold text-emerald-900 flex items-center gap-1.5">
                      <span className="size-2 rounded-full bg-emerald-500 animate-ping" />
                      ⚡ Instant Capture: Michael Scott from Meta Instagram Ad → Assigned to Sarah K.
                    </span>
                    <span className="font-mono text-emerald-700 text-[10px]">0.3s latency</span>
                  </motion.div>
                )}
              </AnimatePresence>

              {QUEUE_LEADS.map((lead) => (
                <div
                  key={lead.id}
                  className="rounded-xl border border-[#ECE9E2] bg-[#FAF8F5] p-3 flex items-center justify-between text-xs"
                >
                  <div className="flex items-center gap-3">
                    <div className="size-7 rounded-lg bg-neutral-900 text-white flex items-center justify-center font-bold text-xs">
                      {lead.name[0]}
                    </div>
                    <div>
                      <span className="font-bold text-neutral-900">{lead.name}</span>
                      <span className="text-[11px] text-neutral-500 ml-2">via {lead.source}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-neutral-500 flex items-center gap-1">
                      <User className="size-3" /> {lead.assignee}
                    </span>
                    <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                      Captured & Synced
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
