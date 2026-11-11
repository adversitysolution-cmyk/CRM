"use client"

import * as React from "react"
import { Loader2 } from "lucide-react"
import { FinderResultPanel, type FinderResult } from "@/components/qr/finder-result"
import type { FinderType } from "@/lib/product-finder"

type Result = FinderResult
const OTHER = "__other__"
const field = "h-11 w-full rounded-xl border border-[#C7D1EE] bg-white px-3 text-sm text-[#0B1020] outline-none focus:border-[#1212C8] focus:ring-1 focus:ring-[#1212C8]"

/** The public QR form. People choose what they want, and it answers on the spot: we have it (with a link), we do not have it right now, or we do not stock it. */
export function FinderForm({ code, organizationName, intro, questionnaire }: { code: string; organizationName: string; intro: string; questionnaire: FinderType[] }) {
  const [typeId, setTypeId] = React.useState(questionnaire.length === 1 ? questionnaire[0].id : "")
  const [answers, setAnswers] = React.useState<Record<string, string>>({})
  const [others, setOthers] = React.useState<Record<string, string>>({})
  const [extra, setExtra] = React.useState("")
  const [form, setForm] = React.useState({ name: "", email: "", phone: "", consent: false, website: "" })
  const [error, setError] = React.useState<string | null>(null)
  const [pending, setPending] = React.useState(false)
  const [result, setResult] = React.useState<Result | null>(null)
  const type = questionnaire.find((item) => item.id === typeId)

  if (questionnaire.length === 0) return <div className="rounded-3xl border border-[#DCE3F5] bg-white p-6 text-center text-sm text-[#4B5575] shadow-sm">Nothing is available to ask about yet. Please ask the store.</div>

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setError(null)
    if (!type) return setError("Please choose what you are looking for")
    const selections: Record<string, string> = {}
    for (const question of type.questions) {
      const value = answers[question.key]
      if (value === OTHER) {
        if (others[question.key]?.trim()) selections[question.key] = others[question.key].trim()
      } else if (value) selections[question.key] = value
    }
    setPending(true)
    try {
      const response = await fetch(`/api/qr/${encodeURIComponent(code)}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ typeId: type.id, selections, other: extra, name: form.name, email: form.email, phone: form.phone, consent: form.consent, website: form.website }),
      })
      const data = (await response.json()) as { ok: boolean; message?: string; result?: Result }
      if (!data.ok || !data.result) setError(data.message ?? "Something went wrong. Please try again.")
      else setResult(data.result)
    } catch {
      setError("We could not reach the server. Please try again.")
    } finally {
      setPending(false)
    }
  }

  if (result) return <FinderResultPanel result={result} />

  return (
    <form onSubmit={submit} className="space-y-5 rounded-3xl border border-[#DCE3F5] bg-white p-6 shadow-[0_30px_70px_-40px_rgba(18,18,200,0.5)]" noValidate>
      <div>
        <h1 className="text-xl font-extrabold tracking-tight text-[#0B1020]">What are you looking for?</h1>
        <p className="mt-1 text-sm text-[#4B5575]">{intro || `Tell us, and we will check straight away if ${organizationName} has it.`}</p>
      </div>

      {questionnaire.length > 1 && (
        <label className="block space-y-1.5">
          <span className="text-xs font-bold text-[#243053]">Type</span>
          <select value={typeId} onChange={(e) => { setTypeId(e.target.value); setAnswers({}); setOthers({}) }} className={field} required>
            <option value="">Choose…</option>
            {questionnaire.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
      )}

      {type?.questions.map((question) => (
        <div key={question.key} className="space-y-1.5">
          <label className="block space-y-1.5">
            <span className="text-xs font-bold text-[#243053]">{question.label}</span>
            <select value={answers[question.key] ?? ""} onChange={(e) => setAnswers((current) => ({ ...current, [question.key]: e.target.value }))} className={field}>
              <option value="">No preference</option>
              {question.values.map((value) => <option key={value} value={value}>{value}</option>)}
              <option value={OTHER}>Something else…</option>
            </select>
          </label>
          {answers[question.key] === OTHER && <input value={others[question.key] ?? ""} onChange={(e) => setOthers((current) => ({ ...current, [question.key]: e.target.value }))} maxLength={80} placeholder={`Which ${question.label.toLowerCase()}?`} className={field} />}
        </div>
      ))}

      {type && (
        <>
          <label className="block space-y-1.5">
            <span className="text-xs font-bold text-[#243053]">Anything else? (optional)</span>
            <textarea value={extra} onChange={(e) => setExtra(e.target.value)} maxLength={300} rows={2} className="w-full rounded-xl border border-[#C7D1EE] bg-white px-3 py-2 text-sm outline-none focus:border-[#1212C8]" />
          </label>
          <div className="space-y-3 border-t border-[#EEF2FB] pt-4">
            <p className="text-xs font-bold text-[#243053]">Where should we send the answer?</p>
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Your name" autoComplete="name" maxLength={120} className={field} />
            <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="Email" autoComplete="email" required className={field} />
            <input type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="Phone (optional)" autoComplete="tel" className={field} />
            {/* A hidden trap for bots. People never see or fill it. */}
            <input value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 opacity-0" />
            <label className="flex items-start gap-2 text-xs text-[#4B5575]">
              <input type="checkbox" checked={form.consent} onChange={(e) => setForm({ ...form, consent: e.target.checked })} className="mt-0.5 size-4 accent-[#1212C8]" />
              <span>Email me about this request, including when it becomes available. I can unsubscribe at any time.</span>
            </label>
          </div>
        </>
      )}

      {error && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">{error}</p>}
      <button type="submit" disabled={pending || !type} className="flex h-12 w-full items-center justify-center rounded-xl bg-[#1212C8] text-sm font-bold text-white disabled:opacity-50">
        {pending ? <Loader2 className="size-5 animate-spin" /> : "Check if you have it"}
      </button>
    </form>
  )
}
