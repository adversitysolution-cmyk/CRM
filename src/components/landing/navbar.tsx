"use client"

import * as React from "react"
import Link from "next/link"
import { motion, useMotionValueEvent, useScroll, useSpring } from "framer-motion"
import { ArrowRight, Menu, X } from "lucide-react"

const LINKS = [
  { href: "#journey", label: "How it works" },
  { href: "#pipelines", label: "Pipelines" },
  { href: "#automation", label: "Automation" },
  { href: "#team", label: "Your team" },
  { href: "#why", label: "Why LeadHub" },
  { href: "#plans", label: "Plans" },
  { href: "#faq", label: "FAQ" },
]

export function Navbar() {
  const [open, setOpen] = React.useState(false)
  const [scrolled, setScrolled] = React.useState(false)
  const { scrollY, scrollYProgress } = useScroll()
  const progress = useSpring(scrollYProgress, { stiffness: 140, damping: 30, mass: 0.4 })
  useMotionValueEvent(scrollY, "change", (value) => setScrolled(value > 12))
  // A reload can land mid-page, before any scroll event fires.
  React.useEffect(() => setScrolled(window.scrollY > 12), [])

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-all duration-300 ${scrolled || open ? "border-b border-[#DDE5F7] bg-white/92 shadow-[0_8px_30px_-18px_rgba(18,18,200,0.35)] backdrop-blur-xl" : "border-b border-transparent bg-transparent"}`}
    >
      <div className="mx-auto flex h-[68px] max-w-7xl items-center justify-between px-5 sm:px-8">
        <Link href="/" className="group flex items-center gap-2.5" aria-label="LeadHub home">
          <span aria-hidden className="size-7 shrink-0 rounded-full bg-brand-dot shadow-[0_2px_10px_-2px_rgba(225,29,29,0.6)] transition-transform duration-300 group-hover:scale-110" />
          <span className="text-xl font-extrabold tracking-tight text-brand">LeadHub</span>
        </Link>

        <nav aria-label="Main" className="hidden items-center gap-1 xl:flex">
          {LINKS.map((link) => (
            <a key={link.href} href={link.href} className="whitespace-nowrap rounded-full px-3.5 py-2 text-[13px] font-semibold text-[#3C4666] transition-colors hover:bg-brand-50 hover:text-brand">
              {link.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-2 xl:flex">
          <Link href="/login" className="rounded-full px-4 py-2 text-[13px] font-semibold text-[#3C4666] transition-colors hover:text-brand">
            Sign in
          </Link>
          <Link
            href="/request-callback"
            className="group inline-flex items-center gap-1.5 rounded-full bg-brand px-5 py-2.5 text-[13px] font-bold text-white shadow-[0_10px_24px_-10px_rgba(18,18,200,0.8)] transition-all hover:-translate-y-0.5 hover:bg-brand-700"
          >
            Request a callback
            <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          className="rounded-xl p-2 text-[#3C4666] hover:bg-brand-50 xl:hidden"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
        >
          {open ? <X className="size-6" /> : <Menu className="size-6" />}
        </button>
      </div>

      {open && (
        <div className="border-t border-[#DDE5F7] bg-white px-5 pb-6 pt-3 xl:hidden">
          <nav aria-label="Mobile" className="flex flex-col">
            {LINKS.map((link) => (
              <a key={link.href} href={link.href} onClick={() => setOpen(false)} className="rounded-xl px-3 py-3 text-base font-semibold text-[#243053] hover:bg-brand-50">
                {link.label}
              </a>
            ))}
          </nav>
          <div className="mt-3 flex flex-col gap-2 border-t border-[#E5EBFA] pt-4">
            <Link href="/login" className="rounded-xl py-2.5 text-center text-sm font-semibold text-[#3C4666]">
              Sign in
            </Link>
            <Link href="/request-callback" className="rounded-full bg-brand py-3 text-center text-sm font-bold text-white">
              Request a callback
            </Link>
          </div>
        </div>
      )}

      <motion.div aria-hidden style={{ scaleX: progress }} className="absolute inset-x-0 bottom-0 h-[2px] origin-left bg-gradient-to-r from-brand via-[#4A5DE0] to-brand-dot" />
    </header>
  )
}
