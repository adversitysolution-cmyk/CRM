"use client"

import * as React from "react"
import { AnimatePresence, motion } from "framer-motion"
import { Clock3, Copy, Layers, Phone, Users } from "lucide-react"
import { BUILT_IN_TEMPLATES } from "@/lib/pipeline-templates"
import { SectionHeading } from "./section-heading"
import { Reveal } from "./reveal"
import { NetworkBackground } from "./network-background"

/** Short names so all six tabs sit on one line. */
const TAB_LABEL: Record<string, string> = {
  "builtin:sales": "Sales",
  "builtin:education": "Education",
  "builtin:real-estate": "Real estate",
  "builtin:clinic": "Clinic",
  "builtin:services": "Agency",
  "builtin:recruitment": "Recruitment",
}

const NICHE: Record<string, string> = {
  "builtin:sales": "Any business",
  "builtin:education": "Schools & colleges",
  "builtin:real-estate": "Property",
  "builtin:clinic": "Clinics",
  "builtin:services": "Agencies",
  "builtin:recruitment": "Hiring",
}

export function PipelineTemplates() {
  const [activeId, setActiveId] = React.useState(BUILT_IN_TEMPLATES[0].id)
  const active = BUILT_IN_TEMPLATES.find((template) => template.id === activeId) ?? BUILT_IN_TEMPLATES[0]

  return (
    <section id="pipelines" className="relative overflow-hidden bg-white py-16 sm:py-20">
      {/* A faint web of connecting dots behind the heading, fading out as the page moves on */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[560px] [mask-image:linear-gradient(to_bottom,black,transparent)]">
        <NetworkBackground tone="light" />
      </div>
      <div aria-hidden className="pointer-events-none absolute left-1/2 top-0 h-[420px] w-[900px] -translate-x-1/2 rounded-full bg-[#1212C8]/[0.06] blur-[120px]" />
      <div className="relative mx-auto max-w-7xl px-5 sm:px-8">
        <SectionHeading
          eyebrow="Pipelines"
          title="A pipeline that speaks your business"
          body="Pick a ready-made pipeline for your kind of work, then rename every stage. Or build your own from scratch. Owners and admins can save their favourites as templates."
        />

        <Reveal className="mt-8">
          <div role="tablist" aria-label="Pipeline templates" className="mx-auto flex max-w-4xl flex-nowrap items-center gap-2 overflow-x-auto px-1 pb-2 sm:justify-center [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {BUILT_IN_TEMPLATES.map((template) => (
              <button
                key={template.id}
                role="tab"
                aria-selected={template.id === activeId}
                type="button"
                onClick={() => setActiveId(template.id)}
                className={`shrink-0 whitespace-nowrap rounded-full border px-5 py-2.5 text-sm font-bold transition-all ${template.id === activeId ? "border-brand bg-brand text-white shadow-[0_12px_28px_-12px_rgba(18,18,200,0.8)]" : "border-[#DCE3F5] bg-white text-[#243053] hover:border-brand/40 hover:bg-[#F5F8FF]"}`}
              >
                {TAB_LABEL[template.id] ?? template.name}
              </button>
            ))}
          </div>
        </Reveal>

        <div className="mt-6 grid items-stretch gap-5 lg:grid-cols-[1.5fr_1fr]">
          <div className="rounded-[28px] border border-[#DCE3F5] bg-[#F5F8FF] p-6 sm:p-8">
            <AnimatePresence mode="wait">
              <motion.div key={active.id} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.35 }}>
                <p className="text-xs font-bold uppercase tracking-wider text-brand">{NICHE[active.id]}</p>
                <h3 className="mt-1 text-2xl font-extrabold tracking-tight">{active.name}</h3>
                <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#4B5575]">{active.description}</p>
                <ol className="mt-8 flex flex-wrap items-center gap-y-3">
                  {active.stages.map((stage, i) => (
                    <motion.li key={stage.name} initial={{ opacity: 0, x: -14 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.06 * i, duration: 0.4 }} className="flex items-center">
                      <span className="inline-flex items-center gap-2 rounded-2xl border border-[#DCE3F5] bg-white px-4 py-3 text-sm font-bold shadow-[0_10px_24px_-16px_rgba(18,18,200,0.45)]">
                        <span className="size-2.5 rounded-full" style={{ backgroundColor: stage.color }} />
                        {stage.name}
                        {stage.kind === "WON" && <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">Won</span>}
                        {stage.kind === "LOST" && <span className="rounded-md bg-red-50 px-1.5 py-0.5 text-[10px] font-bold text-red-700">Lost</span>}
                      </span>
                      {i < active.stages.length - 1 && <span aria-hidden className="mx-1.5 h-px w-5 bg-gradient-to-r from-[#B8C4EE] to-[#7F8FF0]" />}
                    </motion.li>
                  ))}
                </ol>
              </motion.div>
            </AnimatePresence>
          </div>

          <ul className="grid gap-4">
            {[
              [Users, "Give each stage an owner", "Telecallers work the early stages. A business team takes over later ones, and the lead moves to the member with the lightest workload."],
              [Clock3, "Set a clock on every stage", "Add a time limit. Leads that sit too long are flagged, so nobody goes quiet."],
              [Phone, "Choose what happens on entry", "Send an email or a message the moment a lead enters a stage."],
              [Copy, "Make it yours", "Rename, reorder and add stages. Save your own as a template for next time."],
            ].map(([Icon, title, text], i) => {
              const I = Icon as typeof Layers
              return (
                <Reveal key={title as string} delay={i * 0.06}>
                  <li className="flex gap-4 rounded-2xl border border-[#DCE3F5] bg-white p-5 transition-shadow hover:shadow-[0_20px_40px_-24px_rgba(18,18,200,0.5)]">
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#ECF1FF] text-brand"><I className="size-5" /></span>
                    <div>
                      <p className="font-bold">{title as string}</p>
                      <p className="mt-1 text-sm leading-relaxed text-[#4B5575]">{text as string}</p>
                    </div>
                  </li>
                </Reveal>
              )
            })}
          </ul>
        </div>
      </div>
    </section>
  )
}
