"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Loader2, MessageSquarePlus, Phone, Plus, Reply, SquareArrowOutUpRight, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { submitTemplate } from "@/actions/whatsapp-templates"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  CATEGORY_HELP,
  TEMPLATE_LANGUAGES,
  TEMPLATE_LIMITS,
  renderBody,
  templateNameFromTitle,
  validateTemplateDraft,
  variableIndexes,
  type TemplateButton,
  type TemplateCategory,
  type TemplateVariable,
  type VariableSource,
} from "@/lib/whatsapp/templates"

const SOURCES: { value: VariableSource; label: string }[] = [
  { value: "NONE", label: "Typed in each time" },
  { value: "FIRST_NAME", label: "The person's first name (filled in automatically)" },
  { value: "COMPANY", label: "Your company name (filled in automatically)" },
]

const input = "h-10 rounded-xl border-[#C7D1EE] bg-white text-sm"

export function TemplateForm({ companyName }: { companyName: string }) {
  const router = useRouter()
  const [title, setTitle] = React.useState("")
  const [nameEdited, setNameEdited] = React.useState(false)
  const [name, setName] = React.useState("")
  const [language, setLanguage] = React.useState("en_US")
  const [category, setCategory] = React.useState<TemplateCategory>("UTILITY")
  const [header, setHeader] = React.useState<string | null>(null)
  const [body, setBody] = React.useState("")
  const [footer, setFooter] = React.useState<string | null>(null)
  const [buttons, setButtons] = React.useState<TemplateButton[]>([])
  const [details, setDetails] = React.useState<Record<number, Omit<TemplateVariable, "index">>>({})
  const [touched, setTouched] = React.useState(false)
  const [pending, startTransition] = React.useTransition()
  const bodyRef = React.useRef<HTMLTextAreaElement>(null)
  // Where the cursor should land after a blank is added. Applied right after the text changes, so typing straight afterwards is not disturbed.
  const caret = React.useRef<number | null>(null)
  React.useLayoutEffect(() => {
    if (caret.current !== null && bodyRef.current) {
      bodyRef.current.focus()
      bodyRef.current.setSelectionRange(caret.current, caret.current)
      caret.current = null
    }
  }, [body])

  const used = React.useMemo(() => variableIndexes(body).sort((a, b) => a - b), [body])
  const variables: TemplateVariable[] = used.map((index) => ({ index, label: details[index]?.label ?? `Blank ${index}`, example: details[index]?.example ?? "", source: details[index]?.source ?? "NONE" }))
  const draft = { name: nameEdited ? name : templateNameFromTitle(title), language, category, content: { header, body, variables, footer, buttons } }
  const issues = validateTemplateDraft(draft)
  const shown = touched ? issues : []
  const issueFor = (field: string) => shown.filter((issue) => issue.field === field).map((issue) => issue.message)

  function addBlank() {
    const next = (used.length ? Math.max(...used) : 0) + 1
    const element = bodyRef.current
    const token = `{{${next}}}`
    if (!element) return setBody((value) => `${value}${token}`)
    const start = element.selectionStart ?? body.length
    const end = element.selectionEnd ?? body.length
    caret.current = start + token.length
    setBody(`${body.slice(0, start)}${token}${body.slice(end)}`)
  }

  function setDetail(index: number, patch: Partial<Omit<TemplateVariable, "index">>) {
    setDetails((all) => ({ ...all, [index]: { label: all[index]?.label ?? `Blank ${index}`, example: all[index]?.example ?? "", source: all[index]?.source ?? "NONE", ...patch } }))
  }
  const addButton = (button: TemplateButton) => setButtons((list) => [...list, button])

  function submit() {
    setTouched(true)
    if (issues.length > 0) return void toast.error(issues[0].message)
    startTransition(async () => {
      const result = await submitTemplate(draft)
      if (!result.ok) return void toast.error(result.message ?? "Could not send the template to Meta")
      toast.success(result.data?.status === "APPROVED" ? "Template approved" : "Sent to Meta for review. This usually takes a few minutes to a day.")
      router.push("/dashboard/whatsapp/templates")
      router.refresh()
    })
  }

  const preview = renderBody({ body }, Object.fromEntries(variables.map((variable) => [variable.index, variable.example])))
  const Error = ({ field }: { field: string }) => <>{issueFor(field).map((message) => <p key={message} className="mt-1 text-[11px] text-red-600">{message}</p>)}</>

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="space-y-5">
        <section className="space-y-4 rounded-2xl border border-[#DCE3F5] bg-white p-5">
          <h2 className="text-sm font-bold">Basics</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="tpl-title" className="text-xs font-semibold">What is it for?</Label>
              <Input id="tpl-title" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={80} placeholder="For example: Back in stock" className={input} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tpl-name" className="text-xs font-semibold">Template name <span className="font-normal text-neutral-400">(made from the title)</span></Label>
              <Input id="tpl-name" value={nameEdited ? name : templateNameFromTitle(title)} onChange={(event) => { setNameEdited(true); setName(event.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "_")) }} className={`${input} font-mono text-xs`} />
              <Error field="name" />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold">Language</Label>
            <select value={language} onChange={(event) => setLanguage(event.target.value)} aria-label="Language" className="h-10 w-full rounded-xl border border-[#C7D1EE] bg-white px-3 text-sm sm:w-64">
              {TEMPLATE_LANGUAGES.map((item) => <option key={item.code} value={item.code}>{item.label}</option>)}
            </select>
            <p className="text-[11px] text-neutral-500">Write the message in this language. Meta checks that they match.</p>
          </div>
          <fieldset className="space-y-2">
            <legend className="text-xs font-semibold">What kind of message is it?</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {(["UTILITY", "MARKETING"] as const).map((key) => (
                <label key={key} className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-xs ${category === key ? "border-brand bg-[#F5F8FF]" : "border-[#E5EBFA]"}`}>
                  <input type="radio" name="category" checked={category === key} onChange={() => setCategory(key)} className="mt-0.5 accent-[#1212C8]" />
                  <span><span className="font-semibold">{CATEGORY_HELP[key].label}</span><span className="block text-neutral-500">{CATEGORY_HELP[key].hint}</span></span>
                </label>
              ))}
            </div>
            <p className="text-[11px] text-neutral-500">Meta reads the message and may move it to a different kind if it does not fit. Pick honestly: marketing messages cost more, and utility ones are rejected if they sell.</p>
          </fieldset>
        </section>

        <section className="space-y-4 rounded-2xl border border-[#DCE3F5] bg-white p-5">
          <h2 className="text-sm font-bold">The message</h2>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="tpl-header" className="text-xs font-semibold">Heading <span className="font-normal text-neutral-400">(optional)</span></Label>
              <button type="button" onClick={() => setHeader(header === null ? "" : null)} className="text-[11px] font-semibold text-brand hover:underline">{header === null ? "Add a heading" : "Remove heading"}</button>
            </div>
            {header !== null && <Input id="tpl-header" value={header} onChange={(event) => setHeader(event.target.value)} maxLength={TEMPLATE_LIMITS.header} placeholder="A short bold line" className={input} />}
            <Error field="header" />
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="tpl-body" className="text-xs font-semibold">Message</Label>
              <Button type="button" size="sm" variant="outline" onClick={addBlank} className="h-7 rounded-lg border-[#C7D1EE] text-[11px] font-semibold"><Plus className="mr-1 size-3" /> Add a blank to fill in</Button>
            </div>
            <Textarea ref={bodyRef} id="tpl-body" value={body} onChange={(event) => setBody(event.target.value)} maxLength={TEMPLATE_LIMITS.body} placeholder="Hi {{1}}, the laptop you asked about is back in stock." className="min-h-32 rounded-xl border-[#C7D1EE] bg-white text-sm" />
            <p className="text-[11px] text-neutral-500">{body.length} of {TEMPLATE_LIMITS.body}. A blank like {"{{1}}"} is replaced for each person. Don&apos;t start or end the message with one.</p>
            <Error field="body" />
          </div>
          {variables.length > 0 && (
            <div className="space-y-3 rounded-xl bg-[#F5F8FF] p-3">
              <p className="text-xs font-bold">Your blanks</p>
              {variables.map((variable) => (
                <div key={variable.index} className="grid gap-2 sm:grid-cols-[48px_1fr_1fr]">
                  <span className="pt-2 font-mono text-xs text-neutral-500">{`{{${variable.index}}}`}</span>
                  <select aria-label={`Where blank ${variable.index} comes from`} value={variable.source} onChange={(event) => { const source = event.target.value as VariableSource; setDetail(variable.index, { source, label: source === "FIRST_NAME" ? "Customer name" : source === "COMPANY" ? "Company name" : (variable.label.startsWith("Blank") || variable.label === "Customer name" || variable.label === "Company name" ? `Blank ${variable.index}` : variable.label), example: source === "FIRST_NAME" ? (variable.example || "Asha") : source === "COMPANY" ? (variable.example || companyName) : variable.example }) }} className="h-9 rounded-lg border border-[#C7D1EE] bg-white px-2 text-xs">
                    {SOURCES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
                  </select>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {variable.source === "NONE" && <Input aria-label={`Name of blank ${variable.index}`} value={variable.label} onChange={(event) => setDetail(variable.index, { label: event.target.value })} maxLength={40} placeholder="Name, e.g. Product" className="h-9 rounded-lg border-[#C7D1EE] text-xs" />}
                    <Input aria-label={`Example for blank ${variable.index}`} value={variable.example} onChange={(event) => setDetail(variable.index, { example: event.target.value })} maxLength={TEMPLATE_LIMITS.exampleValue} placeholder="Example value" className={`h-9 rounded-lg border-[#C7D1EE] text-xs ${variable.source === "NONE" ? "" : "sm:col-span-2"}`} />
                  </div>
                </div>
              ))}
              <p className="text-[11px] text-neutral-500">Meta reviews your message using the examples, so make them look like real values.</p>
              <Error field="variables" />
            </div>
          )}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="tpl-footer" className="text-xs font-semibold">Footer <span className="font-normal text-neutral-400">(optional)</span></Label>
              <button type="button" onClick={() => setFooter(footer === null ? "" : null)} className="text-[11px] font-semibold text-brand hover:underline">{footer === null ? "Add a footer" : "Remove footer"}</button>
            </div>
            {footer !== null && <Input id="tpl-footer" value={footer} onChange={(event) => setFooter(event.target.value)} maxLength={TEMPLATE_LIMITS.footer} placeholder="For example: Reply STOP to opt out" className={input} />}
            <Error field="footer" />
          </div>
        </section>

        <section className="space-y-3 rounded-2xl border border-[#DCE3F5] bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold">Buttons <span className="font-normal text-neutral-400">(optional)</span></h2>
            <div className="flex flex-wrap gap-1.5">
              <Button type="button" size="sm" variant="outline" disabled={buttons.filter((b) => b.type === "QUICK_REPLY").length >= TEMPLATE_LIMITS.quickReplies} onClick={() => addButton({ type: "QUICK_REPLY", text: "" })} className="h-7 rounded-lg border-[#C7D1EE] text-[11px]"><Reply className="mr-1 size-3" /> Quick reply</Button>
              <Button type="button" size="sm" variant="outline" disabled={buttons.some((b) => b.type === "URL")} onClick={() => addButton({ type: "URL", text: "", url: "https://" })} className="h-7 rounded-lg border-[#C7D1EE] text-[11px]"><SquareArrowOutUpRight className="mr-1 size-3" /> Website</Button>
              <Button type="button" size="sm" variant="outline" disabled={buttons.some((b) => b.type === "PHONE_NUMBER")} onClick={() => addButton({ type: "PHONE_NUMBER", text: "", phone: "+91" })} className="h-7 rounded-lg border-[#C7D1EE] text-[11px]"><Phone className="mr-1 size-3" /> Call</Button>
            </div>
          </div>
          {buttons.length === 0 && <p className="text-[11px] text-neutral-500">Buttons make it one tap to answer, open a page or call you.</p>}
          {buttons.map((button, index) => (
            <div key={index} className="flex flex-wrap items-center gap-2 rounded-xl border border-[#E5EBFA] p-2">
              <span className="w-20 shrink-0 text-[10px] font-semibold uppercase tracking-wide text-neutral-500">{button.type === "QUICK_REPLY" ? "Quick reply" : button.type === "URL" ? "Website" : "Call"}</span>
              <Input aria-label="Button text" value={button.text} maxLength={TEMPLATE_LIMITS.buttonText} onChange={(event) => setButtons((list) => list.map((item, position) => (position === index ? { ...item, text: event.target.value } : item)))} placeholder="Button text" className="h-9 min-w-[140px] flex-1 rounded-lg border-[#C7D1EE] text-xs" />
              {button.type === "URL" && <Input aria-label="Website address" value={button.url} onChange={(event) => setButtons((list) => list.map((item, position) => (position === index && item.type === "URL" ? { ...item, url: event.target.value } : item)))} placeholder="https://" className="h-9 min-w-[180px] flex-1 rounded-lg border-[#C7D1EE] text-xs" />}
              {button.type === "PHONE_NUMBER" && <Input aria-label="Phone number" value={button.phone} onChange={(event) => setButtons((list) => list.map((item, position) => (position === index && item.type === "PHONE_NUMBER" ? { ...item, phone: event.target.value } : item)))} placeholder="+919876543210" className="h-9 min-w-[180px] flex-1 rounded-lg border-[#C7D1EE] text-xs" />}
              <button type="button" aria-label="Remove button" onClick={() => setButtons((list) => list.filter((_, position) => position !== index))} className="rounded-md p-1.5 text-neutral-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="size-4" /></button>
            </div>
          ))}
          <Error field="buttons" />
        </section>

        <div className="flex items-center justify-between gap-3">
          <p className="text-[11px] text-neutral-500">Meta reviews every template. It is usually decided within minutes, sometimes up to a day. You&apos;ll be notified.</p>
          <Button onClick={submit} disabled={pending} className="h-10 rounded-xl bg-brand px-5 text-xs font-semibold text-white hover:bg-brand-700">{pending ? <Loader2 className="size-4 animate-spin" /> : <MessageSquarePlus className="mr-1.5 size-4" />} Send to Meta for approval</Button>
        </div>
      </div>

      <aside className="lg:sticky lg:top-5 lg:self-start">
        <div className="rounded-2xl border border-[#DCE3F5] bg-white p-4">
          <p className="text-[11px] font-bold uppercase tracking-wide text-neutral-500">Preview</p>
          <div className="mt-3 rounded-2xl bg-[#E9EEFB] p-3">
            <div className="max-w-[92%] rounded-2xl rounded-bl-md bg-white p-3 text-xs shadow-2xs">
              {header ? <p className="mb-1 font-bold">{header}</p> : null}
              <p className="whitespace-pre-wrap break-words">{preview || <span className="text-neutral-400">Your message appears here</span>}</p>
              {footer ? <p className="mt-1.5 text-[10px] text-neutral-500">{footer}</p> : null}
              <p className="mt-1 text-right text-[10px] text-neutral-400">10:42 AM</p>
            </div>
            {buttons.filter((button) => button.text.trim()).map((button, index) => (
              <div key={index} className="mt-1.5 max-w-[92%] rounded-xl bg-white px-3 py-2 text-center text-xs font-semibold text-sky-600 shadow-2xs">{button.text}</div>
            ))}
          </div>
        </div>
      </aside>
    </div>
  )
}
