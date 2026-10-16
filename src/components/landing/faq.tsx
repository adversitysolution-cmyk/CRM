import { Plus } from "lucide-react"
import { SectionHeading } from "./section-heading"
import { Reveal } from "./reveal"

export const FAQS = [
  {
    q: "What is LeadHub?",
    a: "LeadHub is an all-in-one CRM for teams of any size. It collects your leads from ads, forms and your website, moves them through pipelines, helps your team call, email and meet them, and automates follow-ups.",
  },
  {
    q: "Who is LeadHub built for?",
    a: "Any business that sells by enquiry: education, real estate, clinics, agencies, recruiters, services and many more. If you have leads and people following them up, from two people to a large team, LeadHub fits.",
  },
  {
    q: "How do leads get into LeadHub?",
    a: "Through Instagram and Facebook lead ads, Google Ads, Google Forms, Microsoft Forms, forms you build in LeadHub, your own website, or any tool that can send a webhook or use our API.",
  },
  {
    q: "Do new leads go straight into a pipeline?",
    a: "No. New leads wait in one place until you choose where they belong. You see how many are waiting, grouped by form, and get a gentle reminder each morning until none are left. You can also pick a pipeline for a form so its leads go there automatically.",
  },
  {
    q: "Can telecallers see my customers' phone numbers and emails?",
    a: "No. Telecallers and business team members see masked phone numbers and emails. They can still call from LeadHub and correct a wrong number, but they cannot read or copy the details. Owners and admins see everything.",
  },
  {
    q: "Can I run email campaigns and automations?",
    a: "Yes. Choose leads from any form, design an email, and send or schedule it. You can also build journeys that send follow-ups automatically when a form is submitted or a lead reaches a stage, and see who opened and clicked.",
  },
  {
    q: "Does LeadHub have meetings and video calls?",
    a: "Yes. Share your booking link, let leads pick a free time, and meet in a video room inside LeadHub. Reminders go out automatically and the meeting appears on your calendar.",
  },
  {
    q: "Is there AI in LeadHub?",
    a: "Yes. LeadHub writes the first draft of a call script, a message or an email for each lead, using the lead's own details and history. Your team edits it and sends.",
  },
  {
    q: "How do I get started?",
    a: "Request a callback. We will show you around, help you connect your forms, set up your pipeline and invite your team.",
  },
  {
    q: "Can I export my data?",
    a: "Yes. You can export your leads to a spreadsheet whenever you want.",
  },
] as const

export function Faq() {
  return (
    <section id="faq" className="relative overflow-hidden bg-white py-16 sm:py-20">
      <div className="mx-auto max-w-4xl px-5 sm:px-8">
        <SectionHeading eyebrow="Questions" title="Good questions, straight answers" />
        <div className="mt-9 space-y-3">
          {FAQS.map((item, i) => (
            <Reveal key={item.q} delay={Math.min(i, 5) * 0.04}>
              <details className="group rounded-2xl border border-[#DCE3F5] bg-white transition-colors open:border-brand/40 open:bg-[#F8FAFF]">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-6 py-5 text-left text-base font-bold text-[#0B1020] [&::-webkit-details-marker]:hidden">
                  {item.q}
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#ECF1FF] text-brand transition-transform duration-300 group-open:rotate-45"><Plus className="size-4" /></span>
                </summary>
                <p className="px-6 pb-6 text-[15px] leading-relaxed text-[#4B5575]">{item.a}</p>
              </details>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  )
}
