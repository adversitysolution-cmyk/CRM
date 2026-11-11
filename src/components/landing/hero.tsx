"use client"

import * as React from "react"
import Link from "next/link"
import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion"
import { ArrowRight, CalendarCheck, Mail, PhoneCall, Sparkles, Workflow } from "lucide-react"
import { LeadFlowScene } from "./lead-flow-scene"

const EASE = [0.22, 1, 0.36, 1] as const

export function Hero() {
  const reduce = useReducedMotion()
  const ref = React.useRef<HTMLElement>(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] })
  const orbY = useTransform(scrollYProgress, [0, 1], [0, 140])
  const sceneY = useTransform(scrollYProgress, [0, 1], [0, -40])

  const fade = (delay: number) => (reduce ? {} : { initial: { opacity: 0, y: 26 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.8, delay, ease: EASE } })

  return (
    <section ref={ref} className="relative overflow-hidden bg-[#F5F8FF] pb-20 pt-32 sm:pt-40">
      {/* The aura: soft colour, a faint grid and the brand's red dot */}
      <motion.div aria-hidden style={{ y: orbY }} className="pointer-events-none absolute inset-0">
        <div className="absolute -left-40 -top-32 size-[620px] rounded-full bg-[#1212C8]/[0.16] blur-[120px]" />
        <div className="absolute -right-32 top-24 size-[520px] rounded-full bg-[#4A5DE0]/[0.20] blur-[110px]" />
        <div className="absolute left-1/2 top-[520px] size-[420px] -translate-x-1/2 rounded-full bg-[#E11D1D]/[0.07] blur-[110px]" />
      </motion.div>
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgba(18,18,200,0.045)_1px,transparent_1px),linear-gradient(to_bottom,rgba(18,18,200,0.045)_1px,transparent_1px)] bg-[size:56px_56px] [mask-image:radial-gradient(70%_55%_at_50%_30%,black,transparent)]" />

      <div className="relative mx-auto max-w-7xl px-5 sm:px-8">
        <div className="mx-auto max-w-4xl text-center">
          <motion.p {...fade(0)} className="inline-flex items-center gap-2 rounded-full border border-[#D5DEF8] bg-white/80 px-4 py-1.5 text-xs font-bold text-[#243053] shadow-[0_8px_24px_-14px_rgba(18,18,200,0.5)] backdrop-blur">
            <span aria-hidden className="size-2 rounded-full bg-brand-dot" />
            Built for teams that sell by enquiry
            <ArrowRight className="size-3 text-brand" />
          </motion.p>

          <motion.h1 {...fade(0.08)} className="mt-6 text-[2.6rem] font-extrabold leading-[1.04] tracking-[-0.03em] text-[#0B1020] sm:text-6xl lg:text-[4.6rem]">
            Every lead found, followed up and{" "}
            <span className="relative inline-block bg-gradient-to-r from-[#1212C8] via-[#3A4BE6] to-[#1212C8] bg-clip-text text-transparent">
              won
              <svg aria-hidden viewBox="0 0 200 14" className="absolute -bottom-2 left-0 h-3 w-full" preserveAspectRatio="none">
                <motion.path d="M2 9 C 50 2, 120 2, 198 8" fill="none" stroke="#E11D1D" strokeWidth="3.5" strokeLinecap="round" initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1, delay: 0.9, ease: EASE }} />
              </svg>
            </span>
            , in one place.
          </motion.h1>

          <motion.p {...fade(0.18)} className="mx-auto mt-7 max-w-2xl text-lg leading-relaxed text-[#4B5575] sm:text-xl">
            LeadHub is the all-in-one CRM for your whole team. Capture leads from ads and forms, send them down the right pipeline, call, email and book meetings, and let automation handle the follow-ups.
          </motion.p>

          <motion.div {...fade(0.28)} className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link
              href="/request-callback"
              className="group inline-flex h-14 w-full items-center justify-center gap-2 rounded-full bg-brand px-8 text-base font-bold text-white shadow-[0_18px_40px_-14px_rgba(18,18,200,0.85)] transition-all hover:-translate-y-0.5 hover:bg-brand-700 sm:w-auto"
            >
              Request a callback
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
            </Link>
            <a
              href="#journey"
              className="inline-flex h-14 w-full items-center justify-center gap-2 rounded-full border border-[#C7D1EE] bg-white/80 px-8 text-base font-bold text-[#243053] backdrop-blur transition-all hover:-translate-y-0.5 hover:bg-white sm:w-auto"
            >
              Watch a lead travel
            </a>
          </motion.div>

          <motion.ul {...fade(0.38)} className="mt-9 flex flex-wrap items-center justify-center gap-x-7 gap-y-3 text-[13px] font-semibold text-[#4B5575]">
            {[
              [Workflow, "Pipelines for your business"],
              [PhoneCall, "A safe workspace for telecallers"],
              [Mail, "Email campaigns and journeys"],
              [CalendarCheck, "Meetings with booking links"],
              [Sparkles, "AI scripts and drafts"],
            ].map(([Icon, label]) => {
              const I = Icon as typeof Workflow
              return (
                <li key={label as string} className="flex items-center gap-2">
                  <I className="size-4 text-brand" />
                  {label as string}
                </li>
              )
            })}
          </motion.ul>
        </div>

        <motion.div style={{ y: sceneY }} className="mt-16 sm:mt-20">
          <motion.div {...(reduce ? {} : { initial: { opacity: 0, y: 50, scale: 0.97 }, animate: { opacity: 1, y: 0, scale: 1 }, transition: { duration: 1, delay: 0.5, ease: EASE } })}>
            <LeadFlowScene />
          </motion.div>
        </motion.div>

        <ul className="mx-auto mt-10 grid max-w-4xl grid-cols-2 gap-4 sm:grid-cols-4">
          {[
            ["7", "ways leads come in"],
            ["6", "ready-made pipelines"],
            ["4", "team roles, each with its own view"],
            ["1", "place for it all"],
          ].map(([value, label]) => (
            <li key={label} className="rounded-2xl border border-[#DCE3F5] bg-white/70 p-5 text-center backdrop-blur">
              <p className="text-4xl font-extrabold tracking-tight text-brand">{value}</p>
              <p className="mt-1 text-xs font-semibold text-[#5B6480]">{label}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
