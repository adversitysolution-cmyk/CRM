"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Loader2, Plus, UserPlus, X } from "lucide-react"
import { toast } from "sonner"
import { addCustomer } from "@/actions/customers"
import { createCustomerDetail } from "@/actions/custom-fields"
import { InterestPicker } from "@/components/products/interest-picker"
import type { InterestChoice } from "@/lib/interest"
import type { PickerProduct } from "@/lib/queries/interests"
import { CUSTOM_FIELD_TYPES, type CustomFieldDef, type CustomFieldTypeName } from "@/lib/custom-fields"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

const inputClass = "h-10 rounded-xl border-[#C7D1EE] bg-white text-sm text-foreground"
const NONE = "none"

type Person = { id: string; name: string; title: string | null }
type Pipeline = { id: string; name: string }

export function AddCustomerDialog({
  fields,
  pipelines,
  assignees,
  canCreateDetail,
  products = [],
}: {
  fields: CustomFieldDef[]
  pipelines: Pipeline[]
  /** Owners and admins choose who looks after the customer; everyone else adds customers to themselves. */
  assignees: Person[] | null
  canCreateDetail: boolean
  products?: PickerProduct[]
}) {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  const [pending, startTransition] = React.useTransition()
  const [details, setDetails] = React.useState(fields)
  const [values, setValues] = React.useState<Record<string, unknown>>({})
  const [form, setForm] = React.useState({ name: "", phone: "", email: "", notes: "", pipelineId: NONE, assigneeId: NONE })
  const [errors, setErrors] = React.useState<Record<string, string[]>>({})
  const [message, setMessage] = React.useState<string | null>(null)
  const [addingDetail, setAddingDetail] = React.useState(false)
  const [interests, setInterests] = React.useState<InterestChoice[]>([])

  // The page reloads the list of details after a change; keep this copy in step with it.
  React.useEffect(() => setDetails(fields), [fields])

  function reset() {
    setForm({ name: "", phone: "", email: "", notes: "", pipelineId: NONE, assigneeId: NONE })
    setValues({})
    setErrors({})
    setMessage(null)
    setAddingDetail(false)
    setInterests([])
  }

  function submit(event: React.FormEvent) {
    event.preventDefault()
    if (addingDetail) {
      setMessage("Press Save detail to keep the new detail, or close it with the X, then add the customer")
      return
    }
    setErrors({})
    setMessage(null)
    startTransition(async () => {
      const result = await addCustomer({
        name: form.name,
        phone: form.phone,
        email: form.email,
        notes: form.notes,
        pipelineId: form.pipelineId === NONE ? null : form.pipelineId,
        assigneeId: form.assigneeId === NONE ? null : form.assigneeId,
        custom: values,
        interests,
      })
      if (!result.ok) {
        setErrors(result.fieldErrors ?? {})
        setMessage(result.message ?? "Could not add the customer")
        return
      }
      const duplicate = result.data?.possibleDuplicate
      toast.success(`${form.name.trim()} added`, {
        description: duplicate ? `This may be the same person as ${duplicate.name ?? "an existing lead"}.` : undefined,
        action: duplicate ? { label: "Open", onClick: () => router.push(`/dashboard/calls/${duplicate.id}`) } : undefined,
      })
      reset()
      setOpen(false)
      router.refresh()
    })
  }

  const first = (key: string) => errors[key]?.[0]

  return (
    <>
      <Button type="button" onClick={() => setOpen(true)} className="h-10 rounded-xl bg-brand px-4 text-xs font-semibold text-white shadow-2xs hover:bg-brand-700">
        <UserPlus className="mr-1.5 size-4" />
        Add customer
      </Button>

      <Dialog open={open} onOpenChange={(next) => { setOpen(next); if (!next) reset() }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl border-[#DCE3F5] bg-white sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-foreground">Add a customer</DialogTitle>
            <DialogDescription className="text-neutral-600">Only the name is required. Add whatever else you know.</DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-4" noValidate>
            {message && (
              <Alert variant="destructive" className="border-red-200 bg-red-50/80 text-xs text-red-800">
                <AlertDescription>{message}</AlertDescription>
              </Alert>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="ac-name" className="text-xs font-semibold text-neutral-700">Name</Label>
              <Input id="ac-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus maxLength={120} className={inputClass} />
              {first("name") && <p className="text-[11px] text-red-600">{first("name")}</p>}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="ac-phone" className="text-xs font-semibold text-neutral-700">Phone</Label>
                <Input id="ac-phone" type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className={inputClass} />
                {first("phone") && <p className="text-[11px] text-red-600">{first("phone")}</p>}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ac-email" className="text-xs font-semibold text-neutral-700">Email</Label>
                <Input id="ac-email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className={inputClass} />
                {first("email") && <p className="text-[11px] text-red-600">{first("email")}</p>}
              </div>
            </div>

            {(details.length > 0 || canCreateDetail) && (
              <div className="space-y-4 rounded-2xl border border-[#DCE3F5] bg-[#F8FAFF] p-4">
                <div>
                  <p className="text-xs font-bold text-neutral-700">Extra details</p>
                  <p className="text-[11px] text-neutral-500">Anything else you want to record about this customer, like a budget or a preferred brand.</p>
                </div>
                {details.map((field) => (
                  <DetailInput
                    key={field.key}
                    field={field}
                    value={values[field.key]}
                    error={first(`custom.${field.key}`)}
                    onChange={(next) => setValues((current) => ({ ...current, [field.key]: next }))}
                  />
                ))}
                {canCreateDetail &&
                  (addingDetail ? (
                    <NewDetail
                      onCancel={() => setAddingDetail(false)}
                      onCreated={(field, value) => {
                        setDetails((current) => [...current, field])
                        if (value) setValues((current) => ({ ...current, [field.key]: value }))
                        setAddingDetail(false)
                        router.refresh()
                      }}
                    />
                  ) : (
                    <button type="button" onClick={() => setAddingDetail(true)} className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline">
                      <Plus className="size-3.5" /> Add detail
                    </button>
                  ))}
              </div>
            )}

            <div className="space-y-2">
              <Label className="text-xs font-semibold text-neutral-700">Product they asked about</Label>
              <InterestPicker products={products} value={interests} onChange={setInterests} />
              {products.length === 0 && <p className="text-[11px] text-neutral-500">Add your products first, then you can link them here.</p>}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ac-notes" className="text-xs font-semibold text-neutral-700">Notes</Label>
              <Textarea id="ac-notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} rows={2} maxLength={2000} className="rounded-xl border-[#C7D1EE] bg-white text-sm" />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-neutral-700">Add to pipeline</Label>
                <Select value={form.pipelineId} onValueChange={(value) => setForm({ ...form, pipelineId: value })}>
                  <SelectTrigger className={inputClass}><SelectValue /></SelectTrigger>
                  <SelectContent className="rounded-xl border-[#DCE3F5] bg-white">
                    <SelectItem value={NONE} className="text-xs">Not yet (keep waiting)</SelectItem>
                    {pipelines.map((pipeline) => <SelectItem key={pipeline.id} value={pipeline.id} className="text-xs">{pipeline.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              {assignees && (
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-neutral-700">Assign to</Label>
                  <Select value={form.assigneeId} onValueChange={(value) => setForm({ ...form, assigneeId: value })}>
                    <SelectTrigger className={inputClass}><SelectValue /></SelectTrigger>
                    <SelectContent className="rounded-xl border-[#DCE3F5] bg-white">
                      <SelectItem value={NONE} className="text-xs">Unassigned</SelectItem>
                      {assignees.map((person) => <SelectItem key={person.id} value={person.id} className="text-xs">{person.name}{person.title ? ` (${person.title})` : ""}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)} className="rounded-xl border-[#C7D1EE] bg-white text-xs font-semibold text-neutral-700 hover:bg-[#ECF1FF]">Cancel</Button>
              <Button type="submit" disabled={pending || !form.name.trim()} className="rounded-xl bg-brand text-xs font-semibold text-white hover:bg-brand-700">
                {pending ? <Loader2 className="size-4 animate-spin" /> : "Add customer"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}

function DetailInput({ field, value, error, onChange }: { field: CustomFieldDef; value: unknown; error?: string; onChange: (value: unknown) => void }) {
  const id = `ac-detail-${field.key}`
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-xs font-semibold text-neutral-700">{field.label}</Label>
      {field.type === "SELECT" ? (
        <Select value={typeof value === "string" ? value : NONE} onValueChange={(next) => onChange(next === NONE ? "" : next)}>
          <SelectTrigger id={id} className={inputClass}><SelectValue /></SelectTrigger>
          <SelectContent className="rounded-xl border-[#DCE3F5] bg-white">
            <SelectItem value={NONE} className="text-xs text-neutral-500">Not set</SelectItem>
            {field.options.map((option) => <SelectItem key={option} value={option} className="text-xs">{option}</SelectItem>)}
          </SelectContent>
        </Select>
      ) : field.type === "MULTI_SELECT" ? (
        <div id={id} className="flex flex-wrap gap-2">
          {field.options.map((option) => {
            const chosen = Array.isArray(value) && value.includes(option)
            return (
              <button
                key={option}
                type="button"
                aria-pressed={chosen}
                onClick={() => onChange(chosen ? (value as string[]).filter((item) => item !== option) : [...(Array.isArray(value) ? value : []), option])}
                className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${chosen ? "border-brand bg-brand text-white" : "border-[#C7D1EE] bg-white text-neutral-700 hover:bg-[#ECF1FF]"}`}
              >
                {option}
              </button>
            )
          })}
        </div>
      ) : (
        <Input
          id={id}
          type={field.type === "DATE" ? "date" : "text"}
          inputMode={field.type === "NUMBER" ? "decimal" : undefined}
          value={typeof value === "string" || typeof value === "number" ? String(value) : ""}
          onChange={(e) => onChange(e.target.value)}
          className={inputClass}
        />
      )}
      {error && <p className="text-[11px] text-red-600">{error}</p>}
    </div>
  )
}

function NewDetail({ onCancel, onCreated }: { onCancel: () => void; onCreated: (field: CustomFieldDef, value: string) => void }) {
  const [label, setLabel] = React.useState("")
  const [type, setType] = React.useState<CustomFieldTypeName>("TEXT")
  const [value, setValue] = React.useState("")
  const [optionsText, setOptionsText] = React.useState("")
  const [error, setError] = React.useState<string | null>(null)
  const [pending, startTransition] = React.useTransition()
  const choice = type === "SELECT" || type === "MULTI_SELECT"

  function save() {
    setError(null)
    startTransition(async () => {
      const options = choice ? optionsText.split(/[,\n]/).map((option) => option.trim()).filter(Boolean) : []
      const result = await createCustomerDetail({ label, type, options })
      if (!result.ok) return setError(result.message ?? "Could not save the detail")
      if (!result.data) return setError("Could not save the detail")
      toast.success(`"${result.data.label}" is now available for every customer`)
      onCreated(result.data, choice ? "" : value)
    })
  }

  return (
    <div className="space-y-3 rounded-xl border border-dashed border-brand/40 bg-white p-3">
      <div className="flex items-center justify-between">
        <p className="text-xs font-bold text-brand">New detail</p>
        <button type="button" onClick={onCancel} aria-label="Cancel new detail" className="text-neutral-400 hover:text-neutral-700"><X className="size-4" /></button>
      </div>
      <div className="space-y-1.5">
        <Label className="text-xs font-semibold text-neutral-700">What do you want to record?</Label>
        <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="For example: Budget" maxLength={60} aria-label="Detail name" className={inputClass} />
      </div>
      <div className="space-y-1.5">
        <Label className="text-xs font-semibold text-neutral-700">What kind of answer is it?</Label>
        <Select value={type} onValueChange={(next) => setType(next as CustomFieldTypeName)}>
          <SelectTrigger aria-label="Detail type" className={inputClass}><SelectValue /></SelectTrigger>
          <SelectContent className="rounded-xl border-[#DCE3F5] bg-white">
            {CUSTOM_FIELD_TYPES.map((item) => <SelectItem key={item} value={item} className="text-xs">{CUSTOM_FIELD_TYPE_HINT[item]}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      {choice ? (
        <div className="space-y-1.5">
          <Label className="text-xs font-semibold text-neutral-700">The choices</Label>
          <Input value={optionsText} onChange={(e) => setOptionsText(e.target.value)} placeholder="Separate with commas: Gold, Silver, Bronze" aria-label="Choices" className={inputClass} />
          <p className="text-[11px] text-neutral-500">After you save, pick this customer&apos;s choice from the list.</p>
        </div>
      ) : (
        <div className="space-y-1.5">
          <Label className="text-xs font-semibold text-neutral-700">This customer&apos;s answer{label.trim() ? ` for ${label.trim()}` : ""}</Label>
          <Input
            value={value}
            onChange={(e) => setValue(e.target.value)}
            type={type === "DATE" ? "date" : "text"}
            inputMode={type === "NUMBER" ? "decimal" : undefined}
            placeholder={type === "NUMBER" ? "For example: 10000" : type === "DATE" ? "" : "For example: MacBook Air"}
            aria-label="Answer for this customer"
            className={inputClass}
          />
        </div>
      )}
      {error && <p className="text-[11px] text-red-600">{error}</p>}
      <p className="text-[11px] text-neutral-500">Every customer will get this detail, so you can fill it in or filter by it later.</p>
      <Button type="button" onClick={save} disabled={pending || !label.trim()} className="h-9 rounded-xl bg-brand px-4 text-xs font-semibold text-white hover:bg-brand-700">
        {pending ? <Loader2 className="size-4 animate-spin" /> : "Save detail"}
      </Button>
    </div>
  )
}

const CUSTOM_FIELD_TYPE_HINT: Record<CustomFieldTypeName, string> = {
  TEXT: "Text (any words)",
  NUMBER: "Number (like an amount)",
  DATE: "Date",
  SELECT: "Choose one from a list",
  MULTI_SELECT: "Choose several from a list",
}
