import { Check, Minus, X } from "lucide-react"
import { SectionHeading } from "./section-heading"
import { Reveal } from "./reveal"

type Mark = "yes" | "partial" | "no"
const ROWS: { label: string; sheet: Mark; big: Mark; us: Mark; note?: string }[] = [
  { label: "Ready to use in days, with our help", sheet: "yes", big: "no", us: "yes" },
  { label: "Pipelines made for your kind of business", sheet: "no", big: "partial", us: "yes" },
  { label: "Telecaller-safe view with masked contacts", sheet: "no", big: "partial", us: "yes" },
  { label: "Email campaigns and journeys included", sheet: "no", big: "partial", us: "yes" },
  { label: "Meetings and booking links included", sheet: "no", big: "partial", us: "yes" },
  { label: "AI call scripts and message drafts", sheet: "no", big: "partial", us: "yes" },
  { label: "Easy for a new hire to learn in a day", sheet: "yes", big: "no", us: "yes" },
]

function Cell({ mark }: { mark: Mark }) {
  if (mark === "yes") return <span className="mx-auto flex size-7 items-center justify-center rounded-full bg-emerald-100 text-emerald-700"><Check className="size-4" aria-label="Yes" /></span>
  if (mark === "partial") return <span className="mx-auto flex size-7 items-center justify-center rounded-full bg-amber-100 text-amber-700"><Minus className="size-4" aria-label="Partly, or at extra cost" /></span>
  return <span className="mx-auto flex size-7 items-center justify-center rounded-full bg-[#EEF0F6] text-[#8A94B2]"><X className="size-4" aria-label="No" /></span>
}

export function WhyLeadHub() {
  return (
    <section id="why" className="relative overflow-hidden bg-white py-16 sm:py-20">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <SectionHeading
          eyebrow="Why LeadHub"
          title="Built to grow with your team"
          body="Heavy enterprise CRMs can take weeks to set up and bury your team in features. Spreadsheets fall apart the day a second person joins. LeadHub is ready in days and keeps up as you grow, from a team of three to a team of three hundred."
        />

        <div className="mt-10 grid items-start gap-8 lg:grid-cols-[1.15fr_1fr]">
          <Reveal>
            <div className="overflow-hidden rounded-[28px] border border-[#DCE3F5] bg-white shadow-[0_30px_70px_-45px_rgba(18,18,200,0.5)]">
              <table className="w-full text-left text-sm">
                <caption className="sr-only">How LeadHub compares with spreadsheets and large enterprise CRMs</caption>
                <thead>
                  <tr className="bg-[#F5F8FF]">
                    <th scope="col" className="px-5 py-4 font-bold text-[#6B7390]">What you get</th>
                    <th scope="col" className="px-3 py-4 text-center text-xs font-bold text-[#6B7390]">Spreadsheets</th>
                    <th scope="col" className="px-3 py-4 text-center text-xs font-bold text-[#6B7390]">Large CRMs</th>
                    <th scope="col" className="bg-brand px-3 py-4 text-center text-xs font-extrabold text-white">LeadHub</th>
                  </tr>
                </thead>
                <tbody>
                  {ROWS.map((row) => (
                    <tr key={row.label} className="border-t border-[#E5EBFA]">
                      <th scope="row" className="px-5 py-4 font-semibold text-[#243053]">{row.label}</th>
                      <td className="px-3 py-4"><Cell mark={row.sheet} /></td>
                      <td className="px-3 py-4"><Cell mark={row.big} /></td>
                      <td className="bg-[#F5F8FF] px-3 py-4"><Cell mark={row.us} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="border-t border-[#E5EBFA] bg-[#FAFBFF] px-5 py-3 text-xs text-[#6B7390]">A dash means partly, or available as an extra or add-on. Every product differs, so check what you need.</p>
            </div>
          </Reveal>

          <div className="grid gap-4">
            {[
              ["Start simple, grow without switching", "Begin with one telecaller and one pipeline. Add team members, business teams, campaigns and journeys when you are ready."],
              ["We set it up with you", "Request a callback and we help you connect your forms, create your pipeline and invite your team, so your first day is productive."],
              ["Your data stays yours", "Every workspace is separate from every other. You can export your leads to a spreadsheet whenever you like."],
            ].map(([title, text], i) => (
              <Reveal key={title} delay={i * 0.08}>
                <div className="rounded-2xl border border-[#DCE3F5] bg-[#F5F8FF] p-6">
                  <p className="flex items-center gap-2.5 text-lg font-extrabold"><span aria-hidden className="size-2.5 rounded-full bg-brand-dot" />{title}</p>
                  <p className="mt-2 text-sm leading-relaxed text-[#4B5575]">{text}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
