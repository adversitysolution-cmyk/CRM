import Link from "next/link"
import { ArrowRight } from "lucide-react"
import { Reveal } from "./reveal"
import { NetworkBackground } from "./network-background"

export function FinalCta() {
  return (
    <section className="relative overflow-hidden bg-gradient-to-b from-[#0B0B96] via-[#1010B4] to-[#0A0A82] py-24 text-white sm:py-32">
      <NetworkBackground tone="dark" />
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute left-1/2 top-0 size-[640px] -translate-x-1/2 rounded-full bg-[#3B4BFF]/25 blur-[140px]" />
        <div className="absolute -bottom-40 right-10 size-[380px] rounded-full bg-[#E11D1D]/[0.14] blur-[130px]" />
      </div>
      <Reveal className="relative z-10 mx-auto max-w-3xl px-5 text-center sm:px-8">
        <span aria-hidden className="mx-auto block size-12 rounded-full bg-brand-dot shadow-[0_8px_40px_-6px_rgba(225,29,29,0.8)]" />
        <h2 className="mt-8 text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-6xl">Your next lead is already on its way.</h2>
        <p className="mx-auto mt-6 max-w-xl text-lg leading-relaxed text-[#C9D3FF]">Let us show you how LeadHub turns enquiries into customers, without the spreadsheets and without the enterprise price tag.</p>
        <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Link href="/request-callback" className="group inline-flex h-14 w-full items-center justify-center gap-2 rounded-full bg-white px-9 text-base font-bold text-brand transition-all hover:-translate-y-0.5 sm:w-auto">
            Request a callback
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
          </Link>
          <Link href="/login" className="inline-flex h-14 w-full items-center justify-center rounded-full border border-white/25 px-9 text-base font-bold text-white transition-colors hover:bg-white/10 sm:w-auto">
            Sign in
          </Link>
        </div>
      </Reveal>
    </section>
  )
}
