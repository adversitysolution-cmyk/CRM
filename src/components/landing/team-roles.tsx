"use client"

import * as React from "react"
import { AnimatePresence, motion } from "framer-motion"
import { Briefcase, Check, Crown, EyeOff, Lock, PhoneCall, ShieldCheck } from "lucide-react"
import { SectionHeading } from "./section-heading"
import { Reveal } from "./reveal"

const ROLES = [
  {
    id: "owner",
    name: "Owner",
    icon: Crown,
    blurb: "Sees the whole business and controls access.",
    phone: "+91 98765 43210",
    email: "priya.sharma@gmail.com",
    stages: ["New enquiry", "Contacted", "Qualified", "Proposal sent", "Won", "Lost"],
    sees: ["Business reports and plan", "Every pipeline and lead", "Team, sources and API keys"],
    never: [],
  },
  {
    id: "admin",
    name: "Admin",
    icon: ShieldCheck,
    blurb: "Runs the day to day: routes leads and manages the team.",
    phone: "+91 98765 43210",
    email: "priya.sharma@gmail.com",
    stages: ["New enquiry", "Contacted", "Qualified", "Proposal sent", "Won", "Lost"],
    sees: ["All leads and pipelines", "Campaigns, journeys and forms", "Assign and reassign leads"],
    never: ["Plan and billing", "Business revenue reports"],
  },
  {
    id: "bd",
    name: "Business developer",
    icon: Briefcase,
    blurb: "Takes over leads at the stages their team handles.",
    phone: "•••••••••210",
    email: "p•••••@gmail.com",
    stages: ["Qualified", "Proposal sent", "Won"],
    sees: ["Leads handed to them", "Their own meetings and calendar", "Only their team's stages"],
    never: ["Early-stage leads", "Other teams' stages", "Full phone and email"],
  },
  {
    id: "tele",
    name: "Telecaller",
    icon: PhoneCall,
    blurb: "Works a focused call queue, nothing else.",
    phone: "•••••••••210",
    email: "p•••••@gmail.com",
    stages: ["New enquiry", "Contacted"],
    sees: ["Their assigned queue", "AI call scripts and message drafts", "Their own performance"],
    never: ["Full phone and email", "Stages owned by others", "Won deals and revenue"],
  },
] as const

export function TeamRoles() {
  const [activeId, setActiveId] = React.useState<(typeof ROLES)[number]["id"]>("tele")
  const role = ROLES.find((entry) => entry.id === activeId) ?? ROLES[3]
  const masked = role.id === "bd" || role.id === "tele"

  return (
    <section id="team" className="relative overflow-hidden bg-white py-16 sm:py-20">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <SectionHeading
          eyebrow="Your team"
          title="Everyone sees exactly what they need"
          body="Add as many telecallers and business developers as you like. Each role gets its own view, so people stay focused and your customers' details stay safe."
        />

        <div className="mt-10 grid items-start gap-8 lg:grid-cols-[1fr_1.1fr]">
          <Reveal>
            <div role="tablist" aria-label="Team roles" className="grid gap-3 sm:grid-cols-2">
              {ROLES.map((entry) => {
                const Icon = entry.icon
                const on = entry.id === activeId
                return (
                  <button
                    key={entry.id}
                    role="tab"
                    aria-selected={on}
                    type="button"
                    onClick={() => setActiveId(entry.id)}
                    className={`group rounded-2xl border p-5 text-left transition-all ${on ? "border-brand bg-[#F5F8FF] shadow-[0_24px_50px_-28px_rgba(18,18,200,0.6)]" : "border-[#DCE3F5] bg-white hover:border-brand/40"}`}
                  >
                    <span className={`flex size-11 items-center justify-center rounded-xl transition-colors ${on ? "bg-brand text-white" : "bg-[#ECF1FF] text-brand"}`}><Icon className="size-5" /></span>
                    <p className="mt-4 text-base font-extrabold">{entry.name}</p>
                    <p className="mt-1 text-sm leading-relaxed text-[#4B5575]">{entry.blurb}</p>
                  </button>
                )
              })}
            </div>
          </Reveal>

          <Reveal delay={0.1}>
            <div className="rounded-[28px] border border-[#DCE3F5] bg-[#F5F8FF] p-5 sm:p-7">
              <p className="text-xs font-bold uppercase tracking-wider text-brand">What a {role.name.toLowerCase()} sees</p>
              <AnimatePresence mode="wait">
                <motion.div key={role.id} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.3 }}>
                  <div className="mt-4 rounded-2xl border border-[#DCE3F5] bg-white p-5">
                    <div className="flex items-center gap-3">
                      <span className="flex size-11 items-center justify-center rounded-full bg-[#ECF1FF] font-extrabold text-brand">P</span>
                      <div>
                        <p className="font-extrabold">Priya Sharma</p>
                        <p className="text-xs text-[#6B7390]">Lead · Instagram ad</p>
                      </div>
                    </div>
                    <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                      <div className="rounded-xl bg-[#F5F8FF] p-3">
                        <dt className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#6B7390]">Phone {masked && <Lock className="size-3" />}</dt>
                        <dd className="mt-1 font-mono text-[13px] font-bold">{role.phone}</dd>
                      </div>
                      <div className="rounded-xl bg-[#F5F8FF] p-3">
                        <dt className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#6B7390]">Email {masked && <Lock className="size-3" />}</dt>
                        <dd className="mt-1 truncate font-mono text-[13px] font-bold">{role.email}</dd>
                      </div>
                    </dl>
                    <p className="mt-4 text-[11px] font-bold uppercase tracking-wider text-[#6B7390]">Stages they can move a lead to</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {role.stages.map((stage) => (
                        <span key={stage} className="rounded-full border border-[#DCE3F5] bg-white px-3 py-1 text-xs font-bold text-[#243053]">{stage}</span>
                      ))}
                    </div>
                  </div>

                  <ul className="mt-5 space-y-2">
                    {role.sees.map((line) => (
                      <li key={line} className="flex items-center gap-2.5 text-sm font-semibold text-[#243053]"><span className="flex size-5 items-center justify-center rounded-full bg-emerald-100 text-emerald-700"><Check className="size-3" /></span>{line}</li>
                    ))}
                    {role.never.map((line) => (
                      <li key={line} className="flex items-center gap-2.5 text-sm font-semibold text-[#6B7390]"><span className="flex size-5 items-center justify-center rounded-full bg-[#E9EDF8] text-[#6B7390]"><EyeOff className="size-3" /></span>Never sees: {line}</li>
                    ))}
                  </ul>
                </motion.div>
              </AnimatePresence>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  )
}
