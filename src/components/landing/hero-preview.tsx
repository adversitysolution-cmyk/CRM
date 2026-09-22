"use client"

import * as React from "react"
import { motion, AnimatePresence } from "framer-motion"
import {
  FileSpreadsheet,
  Activity,
  Code2,
  CheckCircle2,
  Share2,
  Globe,
  Megaphone,
  Download,
  Play,
} from "lucide-react"

type MockLead = {
  id: string
  name: string
  email: string
  phone: string
  source: string
  sourceType: "META_LEAD_ADS" | "GOOGLE_ADS" | "GOOGLE_FORMS" | "WEBHOOK"
  time: string
  status: "Captured" | "Synced"
}

const INITIAL_LEADS: MockLead[] = [
  {
    id: "lead-01",
    name: "Elena Vance",
    email: "elena.vance@techcorp.io",
    phone: "+1 (415) 890-2134",
    source: "Q3 High-Intent Meta Ads",
    sourceType: "META_LEAD_ADS",
    time: "Just now",
    status: "Captured",
  },
  {
    id: "lead-02",
    name: "Marcus Sterling",
    email: "m.sterling@summitventures.com",
    phone: "+1 (212) 555-0199",
    source: "Enterprise Search Campaign",
    sourceType: "GOOGLE_ADS",
    time: "2m ago",
    status: "Synced",
  },
  {
    id: "lead-03",
    name: "Sarah Jenkins",
    email: "sarah.j@growthpath.co",
    phone: "+44 20 7946 0912",
    source: "Pricing Page Form",
    sourceType: "WEBHOOK",
    time: "7m ago",
    status: "Synced",
  },
  {
    id: "lead-04",
    name: "Rajesh Patel",
    email: "rajesh@infinitedigital.in",
    phone: "+91 98201 54321",
    source: "Agency Survey Form",
    sourceType: "GOOGLE_FORMS",
    time: "14m ago",
    status: "Synced",
  },
  {
    id: "lead-05",
    name: "Chloe Dupont",
    email: "chloe.dupont@lumiere.fr",
    phone: "+33 6 12 34 56 78",
    source: "Instagram Story Ad",
    sourceType: "META_LEAD_ADS",
    time: "26m ago",
    status: "Synced",
  },
]

export function HeroPreview() {
  const [activeTab, setActiveTab] = React.useState<"feed" | "excel" | "json">("feed")
  const [leads, setLeads] = React.useState<MockLead[]>(INITIAL_LEADS)
  const [isSimulating, setIsSimulating] = React.useState(false)

  const triggerSimulateLead = () => {
    if (isSimulating) return
    setIsSimulating(true)
    const newLead: MockLead = {
      id: `lead-${Date.now()}`,
      name: "David Kim",
      email: "david.kim@nexuscloud.com",
      phone: "+1 (650) 441-9872",
      source: "Google Ads Lead Extension",
      sourceType: "GOOGLE_ADS",
      time: "Just now",
      status: "Captured",
    }
    setLeads((prev) => [newLead, ...prev.slice(0, 4)])
    setTimeout(() => {
      setIsSimulating(false)
    }, 1200)
  }

  return (
    <div className="relative mx-auto w-full max-w-5xl">
      {/* Main Window Card */}
      <div className="relative overflow-hidden rounded-2xl border border-[#E2DFD8] bg-white shadow-[0_16px_50px_rgba(0,0,0,0.06)]">
        {/* Top Control Bar */}
        <div className="flex flex-wrap items-center justify-between border-b border-[#ECE9E2] px-4 py-3 bg-[#FAF8F5]">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-neutral-500 font-mono">
              app.leadhub.com/dashboard/leads
            </span>
          </div>

          {/* Interactive Mode Switcher */}
          <div className="flex items-center rounded-lg border border-[#E2DFD8] bg-[#F0EDE6] p-0.5">
            <button
              onClick={() => setActiveTab("feed")}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-all ${
                activeTab === "feed"
                  ? "bg-white text-neutral-900 shadow-sm"
                  : "text-neutral-600 hover:text-neutral-900"
              }`}
            >
              <Activity className="size-3.5 text-neutral-700" />
              <span>Live Ingestion</span>
            </button>
            <button
              onClick={() => setActiveTab("excel")}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-all ${
                activeTab === "excel"
                  ? "bg-white text-neutral-900 shadow-sm"
                  : "text-neutral-600 hover:text-neutral-900"
              }`}
            >
              <FileSpreadsheet className="size-3.5 text-neutral-700" />
              <span>Excel Export</span>
            </button>
            <button
              onClick={() => setActiveTab("json")}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-all ${
                activeTab === "json"
                  ? "bg-white text-neutral-900 shadow-sm"
                  : "text-neutral-600 hover:text-neutral-900"
              }`}
            >
              <Code2 className="size-3.5 text-neutral-700" />
              <span>Auto Normalizer</span>
            </button>
          </div>

          {/* Simulate Action Button */}
          <button
            onClick={triggerSimulateLead}
            className="flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-1 text-xs font-medium text-neutral-800 shadow-xs hover:bg-neutral-50 transition-all cursor-pointer"
          >
            <Play className="size-3 text-neutral-900 fill-neutral-900" />
            <span>Simulate Incoming Lead</span>
          </button>
        </div>

        {/* Tab 1: Live Feed */}
        {activeTab === "feed" && (
          <div className="p-4 sm:p-6 space-y-4">
            {/* Stat Row */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl border border-[#ECE9E2] bg-[#FAF8F5] p-3">
                <span className="text-xs font-medium text-neutral-500">Today&apos;s Total Leads</span>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="text-xl font-bold tracking-tight text-neutral-900">1,482</span>
                  <span className="text-xs font-semibold text-emerald-700">+18%</span>
                </div>
              </div>
              <div className="rounded-xl border border-[#ECE9E2] bg-[#FAF8F5] p-3">
                <span className="text-xs font-medium text-neutral-500">Connected Sources</span>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="text-xl font-bold tracking-tight text-neutral-900">5 / 5 Active</span>
                </div>
              </div>
              <div className="rounded-xl border border-[#ECE9E2] bg-[#FAF8F5] p-3">
                <span className="text-xs font-medium text-neutral-500">Sync Speed</span>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="text-xl font-bold tracking-tight text-neutral-900">1.8 ms</span>
                  <span className="text-xs font-semibold text-neutral-500">Instant</span>
                </div>
              </div>
              <div className="rounded-xl border border-[#ECE9E2] bg-[#FAF8F5] p-3">
                <span className="text-xs font-medium text-neutral-500">Deduplication</span>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="text-xl font-bold tracking-tight text-neutral-900">Zero Dups</span>
                </div>
              </div>
            </div>

            {/* Table */}
            <div className="overflow-hidden rounded-xl border border-[#ECE9E2] bg-white">
              <div className="grid grid-cols-12 border-b border-[#ECE9E2] bg-[#FAF8F5] px-4 py-2.5 text-[11px] font-semibold text-neutral-600 uppercase tracking-wider">
                <div className="col-span-4">Lead Contact</div>
                <div className="col-span-4 hidden sm:block">Source Channel</div>
                <div className="col-span-2 hidden md:block">Captured At</div>
                <div className="col-span-4 sm:col-span-4 md:col-span-2 text-right">Status</div>
              </div>

              <div className="divide-y divide-[#ECE9E2]">
                <AnimatePresence initial={false}>
                  {leads.map((lead) => (
                    <motion.div
                      key={lead.id}
                      initial={{ opacity: 0, y: -8, backgroundColor: "#F5F3ED" }}
                      animate={{ opacity: 1, y: 0, backgroundColor: "#FFFFFF" }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.3 }}
                      className="grid grid-cols-12 items-center px-4 py-3 text-xs hover:bg-[#FAF8F5] transition-colors"
                    >
                      {/* Name & Contact */}
                      <div className="col-span-8 sm:col-span-4 flex items-center gap-2.5">
                        <div className="flex size-7 items-center justify-center rounded-lg bg-neutral-900 font-bold text-white text-[11px] shrink-0">
                          {lead.name.charAt(0)}
                        </div>
                        <div className="truncate">
                          <div className="font-semibold text-neutral-900 truncate">{lead.name}</div>
                          <div className="text-[11px] text-neutral-500 font-mono truncate">{lead.email}</div>
                        </div>
                      </div>

                      {/* Source */}
                      <div className="col-span-4 hidden sm:flex items-center gap-1.5 truncate">
                        {lead.sourceType === "META_LEAD_ADS" && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-neutral-300 bg-neutral-100 px-2 py-0.5 text-[10px] font-medium text-neutral-800 shrink-0">
                            <Share2 className="size-2.5" />
                            Meta
                          </span>
                        )}
                        {lead.sourceType === "GOOGLE_ADS" && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-neutral-300 bg-neutral-100 px-2 py-0.5 text-[10px] font-medium text-neutral-800 shrink-0">
                            <Megaphone className="size-2.5" />
                            Google Ads
                          </span>
                        )}
                        {lead.sourceType === "GOOGLE_FORMS" && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-neutral-300 bg-neutral-100 px-2 py-0.5 text-[10px] font-medium text-neutral-800 shrink-0">
                            <FileSpreadsheet className="size-2.5" />
                            G-Form
                          </span>
                        )}
                        {lead.sourceType === "WEBHOOK" && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-neutral-300 bg-neutral-100 px-2 py-0.5 text-[10px] font-medium text-neutral-800 shrink-0">
                            <Globe className="size-2.5" />
                            Website
                          </span>
                        )}
                        <span className="text-neutral-600 truncate text-[11px]">{lead.source}</span>
                      </div>

                      {/* Time */}
                      <div className="col-span-2 hidden md:block text-neutral-500 font-mono text-[11px]">
                        {lead.time}
                      </div>

                      {/* Status */}
                      <div className="col-span-4 sm:col-span-4 md:col-span-2 flex items-center justify-end">
                        <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800 border border-emerald-200">
                          <CheckCircle2 className="size-3 text-emerald-600" />
                          {lead.status}
                        </span>
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: Excel Preview */}
        {activeTab === "excel" && (
          <div className="p-4 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-bold text-neutral-900">Standardized Excel & CSV Output</h4>
                <p className="text-xs text-neutral-500">
                  Formatted OpenXML format. Phone numbers are guaranteed stored as plain text with zero formatting bugs.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 self-start rounded-lg border border-[#E2DFD8] bg-[#FAF8F5] px-3 py-1.5 text-xs font-medium text-neutral-800">
                <Download className="size-3.5 text-neutral-600" />
                <span>1-Click Export Ready</span>
              </span>
            </div>

            <div className="overflow-x-auto rounded-xl border border-[#ECE9E2] bg-white font-mono text-xs">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#ECE9E2] bg-[#FAF8F5] text-neutral-700 text-[11px]">
                    <th className="p-2.5 font-semibold">Date</th>
                    <th className="p-2.5 font-semibold">Time</th>
                    <th className="p-2.5 font-semibold">Name</th>
                    <th className="p-2.5 font-semibold">Email</th>
                    <th className="p-2.5 font-semibold">Phone (Text Format)</th>
                    <th className="p-2.5 font-semibold">Channel</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECE9E2] text-neutral-700">
                  <tr>
                    <td className="p-2.5 text-neutral-500">2026-09-22</td>
                    <td className="p-2.5 text-neutral-500">10:45:12</td>
                    <td className="p-2.5 font-medium text-neutral-900">Elena Vance</td>
                    <td className="p-2.5">elena.vance@techcorp.io</td>
                    <td className="p-2.5 font-semibold text-neutral-900">+14158902134</td>
                    <td className="p-2.5 text-neutral-600">Meta Ads</td>
                  </tr>
                  <tr>
                    <td className="p-2.5 text-neutral-500">2026-09-22</td>
                    <td className="p-2.5 text-neutral-500">10:43:08</td>
                    <td className="p-2.5 font-medium text-neutral-900">Marcus Sterling</td>
                    <td className="p-2.5">m.sterling@summit.com</td>
                    <td className="p-2.5 font-semibold text-neutral-900">+12125550199</td>
                    <td className="p-2.5 text-neutral-600">Google Ads</td>
                  </tr>
                  <tr>
                    <td className="p-2.5 text-neutral-500">2026-09-22</td>
                    <td className="p-2.5 text-neutral-500">10:38:55</td>
                    <td className="p-2.5 font-medium text-neutral-900">Rajesh Patel</td>
                    <td className="p-2.5">rajesh@infinite.in</td>
                    <td className="p-2.5 font-semibold text-neutral-900">+919820154321</td>
                    <td className="p-2.5 text-neutral-600">Google Forms</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between text-[11px] text-neutral-500">
              <span>Includes 3 Sheets: Leads, Daily Summary, and Filters</span>
              <span className="font-medium text-neutral-700">Clean Excel .xlsx</span>
            </div>
          </div>
        )}

        {/* Tab 3: JSON Normalizer */}
        {activeTab === "json" && (
          <div className="p-4 sm:p-6 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-neutral-600 font-medium">Automatic Ingestion Normalizer</span>
              <span className="font-mono text-neutral-500">Latency: 1.4 ms</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs font-mono">
              <div className="rounded-xl border border-[#ECE9E2] bg-[#FAF8F5] p-3.5">
                <div className="mb-2 text-[11px] text-neutral-700 font-bold uppercase tracking-wide">
                  Raw Inbound Webhook
                </div>
                <pre className="text-neutral-700 overflow-x-auto text-[11px] leading-relaxed">
{`{
  "full_name": "Arun Kumar",
  "phone-number": "+91 98765-43210",
  "user_email": "arun@tech.in",
  "budget": "$10,000",
  "seats": 50
}`}
                </pre>
              </div>

              <div className="rounded-xl border border-[#ECE9E2] bg-white p-3.5 shadow-xs">
                <div className="mb-2 text-[11px] text-neutral-900 font-bold uppercase tracking-wide flex items-center justify-between">
                  <span>LeadHub Normalized Entity</span>
                  <span className="text-[10px] text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">Standardized</span>
                </div>
                <pre className="text-neutral-800 overflow-x-auto text-[11px] leading-relaxed">
{`{
  "name": "Arun Kumar",
  "email": "arun@tech.in",
  "phone": "+919876543210",
  "source": "Google Ads",
  "data": {
    "budget": "$10,000",
    "seats": "50"
  }
}`}
                </pre>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
