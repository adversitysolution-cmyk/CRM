"use client"

import * as React from "react"
import { AnimatePresence, motion, useMotionValueEvent, useReducedMotion, useScroll } from "framer-motion"
import { getLenis } from "./smooth-scroll"
import {
  Bell,
  CalendarCheck,
  Check,
  Hourglass,
  Mail,
  PhoneCall,
  Sparkles,
  Trophy,
  UserRound,
  Video,
} from "lucide-react"

const STEPS = [
  {
    id: "capture",
    tag: "1 · Capture",
    title: "A lead arrives from anywhere",
    text: "An Instagram ad, a Google ad, a form on your website. Every enquiry lands in LeadHub the moment it is submitted, with its source attached.",
  },
  {
    id: "waiting",
    tag: "2 · Waiting room",
    title: "Nothing is pushed into a pipeline by accident",
    text: "New leads wait in one tidy place. You see how many are waiting, grouped by form, and get a calm reminder each morning until the count is zero.",
  },
  {
    id: "pipeline",
    tag: "3 · Pipeline",
    title: "You choose where each lead goes",
    text: "Filter by form, pick the leads, and push them into the pipeline you want. Start from a ready-made template or build your own.",
  },
  {
    id: "call",
    tag: "4 · Telecaller",
    title: "A telecaller makes the call",
    text: "They get a clean queue, an AI call script for this exact lead, and an outcome form that suggests the right stage. Contact details stay masked.",
  },
  {
    id: "handoff",
    tag: "5 · Hand-off",
    title: "The right person takes over",
    text: "When a lead reaches a stage owned by your business team, it goes to the member with the lightest workload. They book the meeting with a link.",
  },
  {
    id: "won",
    tag: "6 · Won",
    title: "Won, and never forgotten",
    text: "The lead becomes a customer. Email campaigns and journeys keep them warm, and every call, note, meeting and email stays on one timeline.",
  },
] as const

const SAMPLE = "Sample data for illustration"

function Window({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="overflow-hidden rounded-[26px] border border-white/10 bg-white text-[#0B1020] shadow-[0_50px_100px_-40px_rgba(0,0,0,0.8)]">
      <div className="flex items-center gap-1.5 border-b border-[#E5EBFA] bg-[#F8FAFF] px-4 py-3">
        <span className="size-2.5 rounded-full bg-[#FF5F57]" />
        <span className="size-2.5 rounded-full bg-[#FEBC2E]" />
        <span className="size-2.5 rounded-full bg-[#28C840]" />
        <span className="ml-3 text-[11px] font-bold text-[#5B6480]">{title}</span>
      </div>
      <div className="min-h-[360px] p-5 sm:p-6">{children}</div>
      <p className="border-t border-[#E5EBFA] bg-[#FAFBFF] px-5 py-2 text-[10px] font-semibold text-[#8A94B2]">{SAMPLE}</p>
    </div>
  )
}

const item = (i: number) => ({ initial: { opacity: 0, y: 18 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.5, delay: 0.08 * i, ease: [0.22, 1, 0.36, 1] as const } })

function SceneCapture() {
  const leads = [
    { n: "Priya Sharma", s: "Instagram ad", c: "#E4405F", t: "just now" },
    { n: "Rahul Kumar", s: "Website form", c: "#1212C8", t: "12 s ago" },
    { n: "Anita Mehta", s: "Google Ads", c: "#4285F4", t: "1 min ago" },
    { n: "Karthik R", s: "Google Forms", c: "#0F9D58", t: "3 min ago" },
  ]
  return (
    <Window title="Leads · new">
      <div className="space-y-2.5">
        {leads.map((lead, i) => (
          <motion.div key={lead.n} {...item(i)} className="flex items-center gap-3 rounded-2xl border border-[#E5EBFA] bg-white p-3.5 shadow-[0_8px_20px_-14px_rgba(18,18,200,0.4)]">
            <span className="flex size-10 items-center justify-center rounded-full bg-[#ECF1FF] text-sm font-extrabold text-brand">{lead.n[0]}</span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold">{lead.n}</p>
              <p className="flex items-center gap-1.5 text-xs text-[#5B6480]"><span className="size-2 rounded-full" style={{ backgroundColor: lead.c }} />{lead.s}</p>
            </div>
            <span className="text-[11px] font-semibold text-[#8A94B2]">{lead.t}</span>
          </motion.div>
        ))}
      </div>
    </Window>
  )
}

function SceneWaiting() {
  return (
    <Window title="Overview">
      <motion.div {...item(0)} className="rounded-2xl border border-[#DCE3F5] bg-[#F5F8FF] p-4">
        <div className="flex items-start gap-3">
          <span className="flex size-10 items-center justify-center rounded-xl bg-white text-brand ring-1 ring-[#DCE3F5]"><Hourglass className="size-5" /></span>
          <div className="flex-1">
            <p className="text-sm font-extrabold">8 leads are waiting for a pipeline</p>
            <p className="text-xs text-[#5B6480]">They arrived but nobody has added them to a pipeline yet.</p>
          </div>
        </div>
        <ul className="mt-4 divide-y divide-[#E5EBFA] rounded-xl bg-white ring-1 ring-[#DCE3F5]">
          {[["Open day enquiry form", "5"], ["Instagram offer ad", "3"]].map(([name, count], i) => (
            <motion.li key={name} {...item(i + 1)} className="flex items-center justify-between px-4 py-2.5 text-sm">
              <span className="font-semibold">{name}</span>
              <span className="rounded-full bg-[#E9EFFF] px-2.5 py-0.5 text-xs font-bold text-brand-700">{count}</span>
            </motion.li>
          ))}
        </ul>
      </motion.div>
      <motion.div {...item(3)} className="mt-4 flex items-center gap-3 rounded-2xl border border-[#E5EBFA] p-3.5">
        <span className="flex size-9 items-center justify-center rounded-xl bg-[#ECF1FF] text-brand"><Bell className="size-4" /></span>
        <p className="flex-1 text-xs font-semibold text-[#243053]">Morning reminder: 8 leads still waiting. It stops when the count reaches 0.</p>
      </motion.div>
      <motion.div {...item(4)} className="mt-4 text-right">
        <span className="inline-flex animate-pulse rounded-full bg-brand px-5 py-2.5 text-xs font-bold text-white">Add to pipeline</span>
      </motion.div>
    </Window>
  )
}

function ScenePipeline() {
  const columns = ["New enquiry", "Contacted", "Meeting booked"]
  const uid = React.useId()
  const [positions, setPositions] = React.useState([0, 0, 0, 1])
  React.useEffect(() => {
    const frames = [[0, 0, 0, 1], [0, 0, 1, 1], [0, 1, 1, 2], [0, 1, 2, 2]]
    let i = 0
    const timer = setInterval(() => {
      i = (i + 1) % frames.length
      setPositions(frames[i])
    }, 1600)
    return () => clearInterval(timer)
  }, [])
  const names = ["Priya S", "Rahul K", "Anita M", "Karthik R"]
  return (
    <Window title="Pipeline · Sales funnel">
      <div className="grid grid-cols-3 gap-3">
        {columns.map((column, c) => (
          <div key={column} className="rounded-2xl bg-[#F5F8FF] p-2.5">
            <p className="px-1 pb-2 text-[11px] font-extrabold text-[#243053]">{column}</p>
            <div className="min-h-[220px] space-y-2">
              {names.map((name, n) =>
                positions[n] === c ? (
                  <motion.div layout layoutId={`${uid}-card-${n}`} key={name} transition={{ type: "spring", stiffness: 260, damping: 28 }} className="rounded-xl border border-[#DCE3F5] bg-white p-2.5 shadow-sm">
                    <p className="text-xs font-bold">{name}</p>
                    <p className="mt-0.5 text-[10px] text-[#6B7390]">Sales funnel</p>
                  </motion.div>
                ) : null,
              )}
            </div>
          </div>
        ))}
      </div>
    </Window>
  )
}

function SceneCall() {
  const outcomes = [
    { label: "Connected", stage: "Contacted", note: "Set the next step with a date", color: "#2563EB" },
    { label: "Switched off", stage: "Attempted", note: "Follow-up filled in for tomorrow", color: "#D97706" },
    { label: "Wrong number", stage: "Attempted", note: "Enter the correct number to continue", color: "#DC2626" },
    { label: "Callback requested", stage: "Follow-up", note: "Date and time they asked for", color: "#7C3AED" },
  ]
  const [active, setActive] = React.useState(0)
  React.useEffect(() => {
    const timer = setInterval(() => setActive((value) => (value + 1) % outcomes.length), 2400)
    return () => clearInterval(timer)
  }, [outcomes.length])
  const current = outcomes[active]
  return (
    <Window title="Priya Sharma · Call">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-base font-extrabold">Priya Sharma</p>
          <p className="text-xs text-[#5B6480]">•••••••210 · p•••••@gmail.com</p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-4 py-2 text-xs font-bold text-white"><PhoneCall className="size-3.5" />Call lead</span>
      </div>
      <p className="mt-5 text-[11px] font-bold uppercase tracking-wider text-[#6B7390]">How did the call go?</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {outcomes.map((outcome, i) => (
          <button key={outcome.label} type="button" onClick={() => setActive(i)} className={`rounded-full border px-3.5 py-1.5 text-xs font-bold transition-colors ${i === active ? "border-brand bg-brand text-white" : "border-[#DCE3F5] bg-white text-[#243053] hover:bg-[#F5F8FF]"}`}>
            {outcome.label}
          </button>
        ))}
      </div>
      <AnimatePresence mode="wait">
        <motion.div key={current.label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.3 }} className="mt-4 rounded-2xl border border-[#DCE3F5] bg-[#F5F8FF] p-4">
          <p className="text-xs text-[#5B6480]">LeadHub suggests</p>
          <p className="mt-1 flex items-center gap-2 text-sm font-extrabold"><span className="size-2.5 rounded-full" style={{ backgroundColor: current.color }} />Move to {current.stage}</p>
          <p className="mt-1 text-xs text-[#4B5575]">{current.note}</p>
        </motion.div>
      </AnimatePresence>
      <div className="mt-4 rounded-2xl border border-[#E5EBFA] p-4">
        <p className="flex items-center gap-1.5 text-xs font-extrabold text-brand"><Sparkles className="size-3.5" />AI call script</p>
        <p className="mt-2 text-xs leading-relaxed text-[#4B5575]">“Hi Priya, this is Asha from Bloom Studio. You asked about the weekend batch on our offer ad. Do you have two minutes to see if it fits?”</p>
      </div>
    </Window>
  )
}

function SceneHandoff() {
  return (
    <Window title="Hand-off">
      <div className="flex items-center gap-3">
        <motion.div {...item(0)} className="flex-1 rounded-2xl border border-[#E5EBFA] bg-[#F8FAFF] p-4 text-center">
          <span className="mx-auto flex size-11 items-center justify-center rounded-full bg-[#ECF1FF] text-brand"><PhoneCall className="size-5" /></span>
          <p className="mt-2 text-xs font-extrabold">Telecaller</p>
          <p className="text-[11px] text-[#6B7390]">Qualified the lead</p>
        </motion.div>
        <motion.div initial={{ x: -14, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.3, duration: 0.6 }} className="flex flex-col items-center">
          <span className="rounded-full bg-brand px-3 py-1 text-[10px] font-bold text-white">Priya S</span>
          <span className="mt-1 h-0.5 w-12 bg-gradient-to-r from-brand to-brand-dot" />
        </motion.div>
        <motion.div {...item(2)} className="flex-1 rounded-2xl border border-brand/30 bg-[#F5F8FF] p-4 text-center">
          <span className="mx-auto flex size-11 items-center justify-center rounded-full bg-brand text-white"><UserRound className="size-5" /></span>
          <p className="mt-2 text-xs font-extrabold">Business team</p>
          <p className="text-[11px] text-[#6B7390]">Lightest workload gets it</p>
        </motion.div>
      </div>
      <motion.div {...item(4)} className="mt-5 rounded-2xl border border-[#DCE3F5] p-4">
        <p className="flex items-center gap-2 text-xs font-extrabold"><CalendarCheck className="size-4 text-brand" />Booking link sent to Priya</p>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {["Tue 11:00", "Tue 16:30", "Wed 10:15"].map((slot, i) => (
            <span key={slot} className={`rounded-xl border px-2 py-2 text-center text-xs font-bold ${i === 1 ? "border-brand bg-brand text-white" : "border-[#DCE3F5] text-[#243053]"}`}>{slot}</span>
          ))}
        </div>
      </motion.div>
      <motion.div {...item(5)} className="mt-4 flex items-center gap-3 rounded-2xl bg-emerald-50 p-3.5 text-emerald-800">
        <Video className="size-5" />
        <p className="text-xs font-bold">Meeting booked. It is on your calendar with a video room ready.</p>
      </motion.div>
    </Window>
  )
}

function SceneWon() {
  return (
    <Window title="Customers">
      <motion.div {...item(0)} className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
        <span className="flex size-11 items-center justify-center rounded-full bg-emerald-600 text-white"><Trophy className="size-5" /></span>
        <div className="flex-1">
          <p className="text-sm font-extrabold text-emerald-900">Priya Sharma is now a customer</p>
          <p className="text-xs text-emerald-800">Won in 6 days · every touch is on one timeline</p>
        </div>
        <Check className="size-5 text-emerald-700" />
      </motion.div>
      <motion.div {...item(1)} className="mt-4 rounded-2xl border border-[#E5EBFA] p-4">
        <p className="flex items-center gap-2 text-xs font-extrabold"><Mail className="size-4 text-brand" />Welcome journey · running</p>
        {[["Welcome email", 92], ["Opened", 68], ["Clicked", 31]].map(([label, value], i) => (
          <div key={label as string} className="mt-3">
            <div className="flex justify-between text-[11px] font-bold text-[#243053]"><span>{label}</span><span>{value}%</span></div>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-[#E6ECFB]">
              <motion.div initial={{ width: 0 }} animate={{ width: `${value}%` }} transition={{ duration: 1, delay: 0.3 + i * 0.15, ease: [0.22, 1, 0.36, 1] }} className="h-full rounded-full bg-gradient-to-r from-brand to-[#4A5DE0]" />
            </div>
          </div>
        ))}
      </motion.div>
    </Window>
  )
}

const SCENES = [SceneCapture, SceneWaiting, ScenePipeline, SceneCall, SceneHandoff, SceneWon]

export function JourneyStory() {
  const reduce = useReducedMotion()
  const ref = React.useRef<HTMLDivElement>(null)
  const [index, setIndex] = React.useState(0)
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] })
  useMotionValueEvent(scrollYProgress, "change", (value) => {
    setIndex(Math.min(STEPS.length - 1, Math.max(0, Math.floor(value * STEPS.length * 0.999))))
  })
  const Scene = SCENES[index]
  const indexRef = React.useRef(0)
  indexRef.current = index

  // One scroll gesture moves exactly one step, however fast it is. Trackpad flicks and hard wheel spins
  // keep sending events for a while, so a new step waits until the gesture has settled.
  React.useEffect(() => {
    const STEP_LOCK_MS = 800
    const QUIET_MS = 140
    let busyUntil = 0
    let lastEvent = 0
    let settling = false
    let wasPinned = false
    let enteredAt = 0

    // Note the moment the story becomes pinned, so only momentum from the scroll that brought you here is ignored.
    const watchPin = () => {
      const el = ref.current
      if (!el) return
      const rect = el.getBoundingClientRect()
      const pinned = rect.top <= 2 && rect.bottom >= window.innerHeight - 2
      if (pinned && !wasPinned) {
        enteredAt = performance.now()
        // A hard flick can carry the page well past the first step before the story pins. Stop it right at the
        // first step (or the last, when arriving from below) and drop whatever momentum was left.
        const lenis = getLenis()
        const top = rect.top + window.scrollY
        const range = el.offsetHeight - window.innerHeight
        const progress = (window.scrollY - top) / range
        const fromAbove = progress < 0.5
        const target = top + range * ((fromAbove ? 0.5 : STEPS.length - 0.5) / STEPS.length)
        if (lenis) lenis.scrollTo(target, { immediate: true, force: true })
        else window.scrollTo({ top: target })
      }
      wasPinned = pinned
    }
    window.addEventListener("scroll", watchPin, { passive: true })
    watchPin()

    const goTo = (target: number) => {
      const el = ref.current
      if (!el) return
      const top = el.getBoundingClientRect().top + window.scrollY
      const range = el.offsetHeight - window.innerHeight
      const y = top + ((target + 0.5) / STEPS.length) * range
      const lenis = getLenis()
      if (lenis) lenis.scrollTo(y, { duration: 0.9, force: true })
      else window.scrollTo({ top: y, behavior: "smooth" })
    }

    const onWheel = (event: WheelEvent) => {
      const el = ref.current
      if (!el || window.innerWidth < 1024 || event.ctrlKey) return
      const rect = el.getBoundingClientRect()
      const pinned = rect.top <= 2 && rect.bottom >= window.innerHeight - 2
      if (!pinned) return
      const direction = Math.sign(event.deltaY)
      if (!direction) return
      const next = indexRef.current + direction
      // At either end of the story, let the page scroll on normally.
      if (next < 0 || next >= STEPS.length) return
      event.preventDefault()
      event.stopImmediatePropagation()
      const now = performance.now()
      // Momentum from the scroll that brought you here should not skip the first step.
      if (now - enteredAt < 600) {
        lastEvent = now
        return
      }
      const quiet = now - lastEvent > QUIET_MS
      lastEvent = now
      if (now < busyUntil) {
        settling = true
        return
      }
      if (settling && !quiet) return
      settling = false
      busyUntil = now + STEP_LOCK_MS
      goTo(next)
    }

    document.addEventListener("wheel", onWheel, { passive: false, capture: true })
    return () => {
      document.removeEventListener("wheel", onWheel, { capture: true })
      window.removeEventListener("scroll", watchPin)
    }
  }, [])

  return (
    <section id="journey" aria-label="How a lead travels through LeadHub" className="relative bg-[#06061F] text-white">
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-40 top-20 size-[560px] rounded-full bg-[#1212C8]/30 blur-[140px]" />
        <div className="absolute -right-32 bottom-20 size-[480px] rounded-full bg-[#E11D1D]/[0.12] blur-[140px]" />
      </div>

      {/* Desktop: the scene stays put while the story scrolls past */}
      <div ref={ref} className="relative hidden lg:block" style={{ height: `${STEPS.length * 88}vh` }}>
        <div className="sticky top-0 flex h-screen items-center pt-[72px]">
          <div className="mx-auto grid w-full max-w-7xl grid-cols-[1fr_1.05fr] items-center gap-14 px-8">
            <div>
              <p className="inline-flex items-center gap-2.5 rounded-full border border-white/15 bg-white/[0.06] px-4 py-1.5 text-sm font-extrabold uppercase tracking-[0.14em] text-[#B9C6FF] sm:text-[15px]"><span className="size-2 rounded-full bg-brand-dot" />The journey of a lead</p>
              <h2 className="mt-3 text-4xl font-extrabold leading-[1.06] tracking-tight xl:text-5xl">From first click to loyal customer</h2>
              <ol className="mt-6 space-y-1">
                {STEPS.map((step, i) => (
                  <li key={step.id} className={`relative rounded-2xl border px-5 transition-all duration-500 ${i === index ? "border-white/20 bg-white/[0.07] py-4" : "border-transparent py-2 opacity-45"}`}>
                    <div className={`grid transition-all duration-500 ${i === index ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
                      <p className="overflow-hidden text-[11px] font-bold uppercase tracking-wider text-[#9DB0FF]">{step.tag}</p>
                    </div>
                    <p className={`font-bold transition-all duration-500 ${i === index ? "text-lg" : "text-base"}`}>{step.title}</p>
                    <div className={`grid transition-all duration-500 ${i === index ? "mt-2 grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
                      <p className="overflow-hidden text-sm leading-relaxed text-[#B8C3F0]">{step.text}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
            <div className="relative">
              <div aria-hidden className="absolute -inset-6 rounded-[40px] bg-[radial-gradient(60%_60%_at_50%_50%,rgba(74,93,224,0.35),transparent_70%)]" />
              <div className="relative">
                <AnimatePresence mode="wait">
                  <motion.div key={STEPS[index].id} initial={reduce ? false : { opacity: 0, y: 26, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={reduce ? undefined : { opacity: 0, y: -20, scale: 0.98 }} transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}>
                    <Scene />
                  </motion.div>
                </AnimatePresence>
              </div>
              <div className="mt-5 flex items-center justify-center gap-2" aria-hidden>
                {STEPS.map((step, i) => (
                  <span key={step.id} className={`h-1.5 rounded-full transition-all duration-500 ${i === index ? "w-8 bg-white" : "w-2 bg-white/25"}`} />
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Phones and tablets: a simple stack, no pinned scrolling */}
      <div className="relative mx-auto max-w-2xl px-5 py-16 lg:hidden">
        <p className="inline-flex items-center gap-2.5 rounded-full border border-white/15 bg-white/[0.06] px-4 py-1.5 text-sm font-extrabold uppercase tracking-[0.14em] text-[#B9C6FF] sm:text-[15px]"><span className="size-2 rounded-full bg-brand-dot" />The journey of a lead</p>
        <h2 className="mt-3 text-4xl font-extrabold leading-[1.08] tracking-tight">From first click to loyal customer</h2>
        <div className="mt-10 space-y-14">
          {STEPS.map((step, i) => {
            const Card = SCENES[i]
            return (
              <div key={step.id}>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#9DB0FF]">{step.tag}</p>
                <h3 className="mt-1 text-2xl font-bold">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#B8C3F0]">{step.text}</p>
                <div className="mt-5"><Card /></div>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
