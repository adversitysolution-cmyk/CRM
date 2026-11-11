"use client"

import * as React from "react"
import { motion, useInView } from "framer-motion"
import { BarChart3, CalendarCheck, ClipboardList, FileText, KeyRound, Mail, Receipt, Send, Sparkles, Video } from "lucide-react"
import { SectionHeading } from "./section-heading"
import { Reveal } from "./reveal"

function Card({ className = "", children, delay = 0 }: { className?: string; children: React.ReactNode; delay?: number }) {
  return (
    <Reveal delay={delay} className={className}>
      <div className="group h-full overflow-hidden rounded-[26px] border border-[#DCE3F5] bg-white p-6 transition-all duration-500 hover:-translate-y-1 hover:border-brand/30 hover:shadow-[0_30px_60px_-34px_rgba(18,18,200,0.55)] sm:p-7">{children}</div>
    </Reveal>
  )
}

function Icon({ children }: { children: React.ReactNode }) {
  return <span className="flex size-11 items-center justify-center rounded-xl bg-[#ECF1FF] text-brand transition-colors group-hover:bg-brand group-hover:text-white">{children}</span>
}

function Bars() {
  const ref = React.useRef<HTMLDivElement>(null)
  const inView = useInView(ref, { once: true, margin: "-80px" })
  return (
    <div ref={ref} className="mt-5 space-y-3">
      {[["Delivered", 98], ["Opened", 64], ["Clicked", 27]].map(([label, value], i) => (
        <div key={label as string}>
          <div className="flex justify-between text-xs font-bold text-[#243053]"><span>{label}</span><span>{value}%</span></div>
          <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-[#E6ECFB]">
            <motion.div initial={{ width: 0 }} animate={inView ? { width: `${value}%` } : {}} transition={{ duration: 1.1, delay: 0.15 * i, ease: [0.22, 1, 0.36, 1] }} className="h-full rounded-full bg-gradient-to-r from-brand to-[#4A5DE0]" />
          </div>
        </div>
      ))}
    </div>
  )
}

export function Everything() {
  return (
    <section id="features" className="relative overflow-hidden bg-[#F5F8FF] py-16 sm:py-20">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <SectionHeading
          eyebrow="All in one"
          title="Everything you need, nothing you have to stitch together"
          body="Most teams juggle a spreadsheet, an email tool, a calendar and a few chat groups. LeadHub brings them into one calm workspace."
        />

        <div className="mt-10 grid gap-5 lg:grid-cols-6">
          <Card className="lg:col-span-3">
            <Icon><Mail className="size-5" /></Icon>
            <h3 className="mt-4 text-xl font-extrabold">Email campaigns that reach the right people</h3>
            <p className="mt-2 text-sm leading-relaxed text-[#4B5575]">Choose leads from any form, design the email, send now or schedule. See delivery, opens, clicks and who unsubscribed. Unsubscribe links are added for you.</p>
            <Bars />
          </Card>

          <Card className="lg:col-span-3" delay={0.06}>
            <Icon><FileText className="size-5" /></Icon>
            <h3 className="mt-4 text-xl font-extrabold">Forms that look great and fill your CRM</h3>
            <p className="mt-2 text-sm leading-relaxed text-[#4B5575]">Build a form in minutes with your logo and cover image, share the link or embed it on your website, and choose which pipeline its leads should enter.</p>
            <div className="mt-5 rounded-2xl border border-[#DCE3F5] bg-[#F8FAFF] p-4">
              <div className="rounded-xl border border-[#E5EBFA] bg-white p-4">
                <p className="text-sm font-extrabold">Book a free consultation</p>
                <div className="mt-3 space-y-2">
                  <div className="h-9 rounded-lg border border-[#DCE3F5] bg-[#FAFBFF] px-3 text-xs leading-9 text-[#8A94B2]">Full name</div>
                  <div className="h-9 rounded-lg border border-[#DCE3F5] bg-[#FAFBFF] px-3 text-xs leading-9 text-[#8A94B2]">Email address</div>
                  <div className="h-9 w-28 rounded-lg bg-brand text-center text-xs font-bold leading-9 text-white">Submit</div>
                </div>
              </div>
            </div>
          </Card>

          <Card className="lg:col-span-2" delay={0.04}>
            <Icon><Video className="size-5" /></Icon>
            <h3 className="mt-4 text-lg font-extrabold">Meetings, built in</h3>
            <p className="mt-2 text-sm leading-relaxed text-[#4B5575]">Share your booking link. People pick a free time, you both get a reminder, and the meeting opens in a video room inside LeadHub. No other tool needed.</p>
            <div className="mt-5 flex flex-wrap gap-2">
              {["Tue 11:00", "Tue 16:30", "Wed 10:15"].map((slot, i) => <span key={slot} className={`rounded-full border px-3 py-1.5 text-xs font-bold ${i === 1 ? "border-brand bg-brand text-white" : "border-[#DCE3F5] text-[#243053]"}`}>{slot}</span>)}
            </div>
          </Card>

          <Card className="lg:col-span-2" delay={0.08}>
            <Icon><Sparkles className="size-5" /></Icon>
            <h3 className="mt-4 text-lg font-extrabold">AI that writes the first draft</h3>
            <p className="mt-2 text-sm leading-relaxed text-[#4B5575]">Get a call script, a message or an email written from the lead&apos;s own details and history. Edit it, then send.</p>
            <p className="mt-5 rounded-2xl bg-[#F5F8FF] p-3.5 text-xs leading-relaxed text-[#4B5575]">“Hi Priya, thanks for asking about the weekend batch. Would Saturday at 11 suit you for a quick call?”</p>
          </Card>

          <Card className="lg:col-span-2" delay={0.12}>
            <Icon><CalendarCheck className="size-5" /></Icon>
            <h3 className="mt-4 text-lg font-extrabold">A dashboard that tells you the day</h3>
            <p className="mt-2 text-sm leading-relaxed text-[#4B5575]">Your calendar, your follow-ups, who is waiting and what needs attention, the moment you sign in.</p>
            <div className="mt-5 grid grid-cols-7 gap-1.5">
              {Array.from({ length: 14 }).map((_, i) => (
                <span key={i} className={`flex aspect-square items-center justify-center rounded-lg text-[11px] font-bold ${i === 4 ? "bg-brand text-white" : i === 8 || i === 10 ? "bg-[#ECF1FF] text-brand" : "bg-[#F5F8FF] text-[#6B7390]"}`}>{i + 8}</span>
              ))}
            </div>
          </Card>

          <Card className="lg:col-span-2" delay={0.04}>
            <Icon><ClipboardList className="size-5" /></Icon>
            <h3 className="mt-4 text-lg font-extrabold">Every touch on one timeline</h3>
            <p className="mt-2 text-sm leading-relaxed text-[#4B5575]">Calls, notes, emails, meetings and stage changes sit together on the lead, in your time zone.</p>
          </Card>

          <Card className="lg:col-span-2" delay={0.08}>
            <Icon><Receipt className="size-5" /></Icon>
            <h3 className="mt-4 text-lg font-extrabold">Quotes and payments</h3>
            <p className="mt-2 text-sm leading-relaxed text-[#4B5575]">Send a quotation as a PDF and record payments against the lead, on the plans that include them.</p>
          </Card>

          <Card className="lg:col-span-2" delay={0.12}>
            <Icon><BarChart3 className="size-5" /></Icon>
            <h3 className="mt-4 text-lg font-extrabold">Reports owners trust</h3>
            <p className="mt-2 text-sm leading-relaxed text-[#4B5575]">See what each source brings, how fast leads move and how your team is doing. Export leads to a spreadsheet any time.</p>
          </Card>

          <Card className="lg:col-span-3" delay={0.06}>
            <Icon><Send className="size-5" /></Icon>
            <h3 className="mt-4 text-lg font-extrabold">Connect the channels you already use</h3>
            <p className="mt-2 text-sm leading-relaxed text-[#4B5575]">Instagram and Facebook lead ads, Google Ads, Google Forms, Microsoft Forms, your own website forms, and any tool that can send a webhook.</p>
            <div className="mt-5 flex flex-wrap gap-2">
              {["Instagram & Facebook", "Google Ads", "Google Forms", "Microsoft Forms", "Website forms", "Webhooks"].map((name) => (
                <span key={name} className="rounded-full border border-[#DCE3F5] bg-[#F8FAFF] px-3 py-1.5 text-xs font-bold text-[#243053]">{name}</span>
              ))}
            </div>
          </Card>

          <Card className="lg:col-span-3" delay={0.1}>
            <Icon><KeyRound className="size-5" /></Icon>
            <h3 className="mt-4 text-lg font-extrabold">Open when you need it</h3>
            <p className="mt-2 text-sm leading-relaxed text-[#4B5575]">Use API keys and webhooks to send leads in from your own software, or to tell other tools when something happens.</p>
            <pre className="mt-5 overflow-x-auto rounded-2xl bg-[#0B1020] p-4 font-mono text-[11.5px] leading-relaxed text-[#C9D3FF]"><code>{`POST /api/hooks/YOUR_TOKEN
{ "name": "Priya", "phone": "…", "source": "Offer page" }`}</code></pre>
          </Card>
        </div>
      </div>
    </section>
  )
}
