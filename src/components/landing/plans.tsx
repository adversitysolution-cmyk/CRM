import Link from "next/link"
import { ArrowRight, Check } from "lucide-react"
import { SectionHeading } from "./section-heading"
import { Reveal } from "./reveal"

const PLANS = [
  {
    name: "Basic",
    tagline: "For teams getting organised",
    highlight: false,
    items: ["Lead capture from forms, ads and webhooks", "Pipelines, templates and the call queue", "Email campaigns, journeys and forms", "Team roles, business teams and masked contacts", "WhatsApp and email actions on any stage"],
  },
  {
    name: "Pro",
    tagline: "For teams that meet clients and send quotes",
    highlight: true,
    items: ["Everything in Basic", "Meeting actions on pipeline stages", "Quotations on a lead, as a PDF", "Your calendar and booking links in the flow"],
  },
  {
    name: "Enterprise",
    tagline: "For businesses that need the full picture",
    highlight: false,
    items: ["Everything in Pro", "Payment tracking on every lead", "Webhooks that fire when a stage changes"],
  },
]

export function Plans() {
  return (
    <section id="plans" className="relative overflow-hidden bg-[#F5F8FF] py-16 sm:py-20">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <SectionHeading
          eyebrow="Plans"
          title="Start simple. Add more when you need it."
          body="Every plan includes the core CRM. Higher plans unlock more actions on your pipeline stages. We share pricing on a short call, so you pay for what fits."
        />

        <div className="mt-10 grid gap-5 lg:grid-cols-3">
          {PLANS.map((plan, i) => (
            <Reveal key={plan.name} delay={i * 0.08}>
              <div className={`relative flex h-full flex-col rounded-[28px] border p-7 ${plan.highlight ? "border-brand bg-[#0B0B3B] text-white shadow-[0_40px_80px_-40px_rgba(18,18,200,0.8)]" : "border-[#DCE3F5] bg-white"}`}>
                {plan.highlight && <span className="absolute right-6 top-6 rounded-full bg-brand-dot px-3 py-1 text-[11px] font-bold text-white">Most popular</span>}
                <p className="text-sm font-bold uppercase tracking-wider opacity-70">{plan.name}</p>
                <p className="mt-2 text-xl font-extrabold leading-snug">{plan.tagline}</p>
                <ul className="mt-6 flex-1 space-y-3">
                  {plan.items.map((item) => (
                    <li key={item} className="flex items-start gap-2.5 text-sm font-medium">
                      <span className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full ${plan.highlight ? "bg-white/15 text-white" : "bg-emerald-100 text-emerald-700"}`}><Check className="size-3" /></span>
                      <span className={plan.highlight ? "text-[#DCE3FF]" : "text-[#243053]"}>{item}</span>
                    </li>
                  ))}
                </ul>
                <Link href="/request-callback" className={`mt-8 inline-flex h-12 items-center justify-center gap-2 rounded-full text-sm font-bold transition-all hover:-translate-y-0.5 ${plan.highlight ? "bg-white text-brand" : "bg-brand text-white hover:bg-brand-700"}`}>
                  Talk to us <ArrowRight className="size-4" />
                </Link>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  )
}
