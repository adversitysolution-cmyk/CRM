"use client"

import * as React from "react"
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core"
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import {
  AlignLeft,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Copy,
  CornerDownRight,
  GripVertical,
  List,
  Lock,
  MessageCircle,
  Phone,
  Plus,
  ToggleLeft,
  Trash2,
  Type,
  X,
  type LucideIcon,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import type { LeadFormField, LeadFormKind } from "@/lib/lead-form-definition"

export type NewQuestion = { type: LeadFormField["type"]; preset?: "YESNO" | "WHATSAPP_OPTIN" }

const MAX_QUESTIONS = 20

const KIND_META: Record<LeadFormField["type"], { label: string; icon: LucideIcon }> = {
  TEXT: { label: "Short text", icon: Type },
  EMAIL: { label: "Email", icon: Type },
  PHONE: { label: "Phone", icon: Phone },
  TEXTAREA: { label: "Long answer", icon: AlignLeft },
  SELECT: { label: "Dropdown", icon: List },
  CHECKBOX: { label: "Checkbox", icon: CheckSquare },
}

const TILES: { label: string; hint: string; icon: LucideIcon; add: NewQuestion }[] = [
  { label: "Short text", hint: "A name, a city, one line", icon: Type, add: { type: "TEXT" } },
  { label: "Long answer", hint: "Details in their own words", icon: AlignLeft, add: { type: "TEXTAREA" } },
  { label: "Phone", hint: "Checked as a real number", icon: Phone, add: { type: "PHONE" } },
  { label: "Dropdown", hint: "Pick one from a list", icon: List, add: { type: "SELECT" } },
  { label: "Yes / No", hint: "A quick either-or", icon: ToggleLeft, add: { type: "SELECT", preset: "YESNO" } },
  { label: "Checkbox", hint: "Tick to agree or confirm", icon: CheckSquare, add: { type: "CHECKBOX" } },
  { label: "WhatsApp opt-in", hint: "Permission to message them on WhatsApp", icon: MessageCircle, add: { type: "CHECKBOX", preset: "WHATSAPP_OPTIN" } },
]

const CHANGEABLE: LeadFormField["type"][] = ["TEXT", "TEXTAREA", "PHONE", "SELECT", "CHECKBOX"]

export const optionsFor = (source: LeadFormField): { value: string; label: string }[] =>
  source.type === "CHECKBOX"
    ? [{ value: "true", label: "Checked (Yes)" }, { value: "false", label: "Not checked (No)" }]
    : source.options.map((option) => option.trim()).filter(Boolean).map((option) => ({ value: option, label: option }))

function summary(field: LeadFormField, fields: LeadFormField[]) {
  const parts = [KIND_META[field.type].label]
  if (field.required) parts.push("Required")
  if (field.type === "SELECT") parts.push(`${field.options.filter(Boolean).length} choices`)
  const source = field.showWhen ? fields.find((item) => item.key === field.showWhen!.fieldKey) : undefined
  return { text: parts.join(" · "), source }
}

/**
 * The question list. Each question is a card you can drag by its handle (or move with the keyboard), open to edit in place,
 * copy or remove. The open card is the editor, so there is nothing to scroll to.
 */
export function QuestionBuilder({
  kind,
  fields,
  editable,
  selectedId,
  onSelect,
  onReorder,
  onUpdate,
  onChangeType,
  onAdd,
  onAddFollowUp,
  onDuplicate,
  onDelete,
  onRestoreConsent,
}: {
  kind: LeadFormKind
  fields: LeadFormField[]
  editable: boolean
  selectedId: string
  onSelect: (id: string) => void
  onReorder: (from: number, to: number) => void
  onUpdate: (id: string, patch: Partial<LeadFormField>) => void
  onChangeType: (id: string, type: LeadFormField["type"]) => void
  onAdd: (question: NewQuestion) => void
  onAddFollowUp: (source: LeadFormField, value: string) => void
  onDuplicate: (id: string) => void
  onDelete: (id: string) => void
  onRestoreConsent: () => void
}) {
  const [picking, setPicking] = React.useState(false)
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }))
  const full = fields.length >= MAX_QUESTIONS
  const listRef = React.useRef<HTMLDivElement>(null)

  function dragEnd(event: DragEndEvent) {
    if (!event.over || event.active.id === event.over.id) return
    const from = fields.findIndex((item) => item.id === event.active.id)
    const to = fields.findIndex((item) => item.id === event.over!.id)
    if (from >= 0 && to >= 0) onReorder(from, to)
  }

  // When a question is added, bring it into view.
  const lastCount = React.useRef(fields.length)
  React.useEffect(() => {
    if (fields.length > lastCount.current) listRef.current?.querySelector<HTMLElement>(`[data-question="${selectedId}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" })
    lastCount.current = fields.length
  }, [fields.length, selectedId])

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-foreground">Questions</h2>
          <p className="mt-1 text-xs leading-5 text-neutral-500">Drag the handle to change the order. Click a question to edit it.</p>
        </div>
        <span className="shrink-0 rounded-full bg-[#ECF1FF] px-2.5 py-1 text-[11px] font-semibold text-neutral-600">{fields.length} / {MAX_QUESTIONS}</span>
      </div>

      <div ref={listRef}>
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={dragEnd}>
          <SortableContext items={fields.map((item) => item.id)} strategy={verticalListSortingStrategy}>
            <ul className="space-y-2">
              {fields.map((item) => (
                <QuestionCard
                  key={item.id}
                  field={item}
                  fields={fields}
                  kind={kind}
                  editable={editable}
                  open={selectedId === item.id}
                  onSelect={() => onSelect(selectedId === item.id ? "" : item.id)}
                  onUpdate={(patch) => onUpdate(item.id, patch)}
                  onChangeType={(type) => onChangeType(item.id, type)}
                  onAddFollowUp={onAddFollowUp}
                  onSelectOther={onSelect}
                  onDuplicate={() => onDuplicate(item.id)}
                  onDelete={() => onDelete(item.id)}
                />
              ))}
            </ul>
          </SortableContext>
        </DndContext>
      </div>

      {editable && (
        <div className="rounded-2xl border border-dashed border-[#C7D1EE] bg-[#F8FAFF] p-3">
          {picking ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-foreground">What kind of question?</p>
                <button type="button" onClick={() => setPicking(false)} aria-label="Close" className="rounded-md p-1 text-neutral-500 hover:bg-white"><X className="size-4" /></button>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {TILES.map((tile) => (
                  <button
                    key={tile.label}
                    type="button"
                    disabled={full}
                    onClick={() => { onAdd(tile.add); setPicking(false) }}
                    className="flex items-center gap-3 rounded-xl border border-[#DCE3F5] bg-white p-3 text-left transition-colors hover:border-brand/50 hover:bg-[#F3F6FF] disabled:opacity-50"
                  >
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#ECF1FF] text-brand"><tile.icon className="size-4" /></span>
                    <span className="min-w-0"><span className="block text-xs font-semibold text-foreground">{tile.label}</span><span className="block truncate text-[11px] text-neutral-500">{tile.hint}</span></span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <Button type="button" variant="ghost" disabled={full} onClick={() => setPicking(true)} className="h-11 w-full rounded-xl text-xs font-semibold text-brand hover:bg-white">
              <Plus className="mr-1.5 size-4" /> {full ? `A form can have up to ${MAX_QUESTIONS} questions` : "Add a question"}
            </Button>
          )}
        </div>
      )}

      {kind === "SIGNUP" && !fields.some((item) => item.key === "consent") && (
        <Button type="button" variant="outline" disabled={!editable || full} onClick={onRestoreConsent} className="w-full rounded-xl text-xs">Restore required consent question</Button>
      )}
    </div>
  )
}

function QuestionCard({
  field,
  fields,
  kind,
  editable,
  open,
  onSelect,
  onUpdate,
  onChangeType,
  onAddFollowUp,
  onSelectOther,
  onDuplicate,
  onDelete,
}: {
  field: LeadFormField
  fields: LeadFormField[]
  kind: LeadFormKind
  editable: boolean
  open: boolean
  onSelect: () => void
  onUpdate: (patch: Partial<LeadFormField>) => void
  onChangeType: (type: LeadFormField["type"]) => void
  onAddFollowUp: (source: LeadFormField, value: string) => void
  onSelectOther: (id: string) => void
  onDuplicate: () => void
  onDelete: () => void
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: field.id, disabled: !editable })
  const locked = field.key === "email" || (kind === "SIGNUP" && field.key === "consent")
  const protectedKey = field.key === "email" || field.key === "consent"
  const Icon = KIND_META[field.type].icon
  const { text, source } = summary(field, fields)
  const index = fields.findIndex((item) => item.id === field.id)
  const labelRef = React.useRef<HTMLInputElement>(null)
  const wasOpen = React.useRef(open)
  React.useEffect(() => {
    if (open && !wasOpen.current && editable) labelRef.current?.select()
    wasOpen.current = open
  }, [open, editable])

  return (
    <li
      ref={setNodeRef}
      data-question={field.id}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`rounded-2xl border bg-white transition-shadow ${open ? "border-brand shadow-[0_6px_24px_-12px_rgba(18,18,200,0.35)]" : "border-[#DCE3F5] hover:border-brand/40"} ${isDragging ? "relative z-20 opacity-90 shadow-xl" : ""}`}
    >
      <div className="flex items-center gap-1 p-2">
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          disabled={!editable}
          aria-label={`Move ${field.label || "question"}. Press space, then the arrow keys`}
          className="flex size-8 shrink-0 cursor-grab touch-none items-center justify-center rounded-lg text-neutral-400 hover:bg-[#ECF1FF] hover:text-neutral-700 active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-30"
        >
          <GripVertical className="size-4" />
        </button>
        <button type="button" onClick={onSelect} aria-expanded={open} className="flex min-w-0 flex-1 items-center gap-3 rounded-lg px-1 py-1 text-left">
          <span className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${open ? "bg-brand text-white" : "bg-[#ECF1FF] text-brand"}`}><Icon className="size-4" /></span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-1.5 truncate text-xs font-semibold text-foreground">
              <span className="truncate">{field.label || "Untitled question"}</span>
              {field.required && <span className="text-red-600" aria-hidden>*</span>}
              {locked && <Lock className="size-3 shrink-0 text-neutral-400" aria-label="Always needed" />}
            </span>
            <span className="block truncate text-[11px] text-neutral-500">{text}</span>
            {source && field.showWhen && (
              <span className="mt-0.5 flex items-center gap-1 truncate text-[10px] font-semibold text-brand">
                <CornerDownRight className="size-3 shrink-0" />
                <span className="truncate">Only if {source.label} {field.showWhen.operator === "EQUALS" ? "is" : "is not"} {source.type === "CHECKBOX" ? (field.showWhen.value === "true" ? "checked" : "unchecked") : field.showWhen.value}</span>
              </span>
            )}
          </span>
          {open ? <ChevronDown className="size-4 shrink-0 text-neutral-400" /> : <ChevronRight className="size-4 shrink-0 text-neutral-400" />}
        </button>
      </div>

      {open && (
        <div className="space-y-4 border-t border-[#E7EDFA] p-4">
          <div className="space-y-1.5">
            <Label htmlFor={`label-${field.id}`} className="text-[11px] font-semibold text-neutral-600">Question</Label>
            <Input
              id={`label-${field.id}`}
              ref={labelRef}
              value={field.label}
              maxLength={100}
              onChange={(event) => onUpdate({ label: event.target.value })}
              disabled={!editable}
              className="h-11 rounded-xl border-[#C7D1EE] bg-white text-sm font-semibold"
            />
          </div>

          {field.type !== "CHECKBOX" && field.type !== "SELECT" && (
            <div className="space-y-1.5">
              <Label htmlFor={`ph-${field.id}`} className="text-[11px] font-semibold text-neutral-600">Hint inside the box <span className="font-normal text-neutral-400">(optional)</span></Label>
              <Input id={`ph-${field.id}`} value={field.placeholder} maxLength={120} onChange={(event) => onUpdate({ placeholder: event.target.value })} disabled={!editable} placeholder="For example: Your full name" className="h-10 rounded-xl border-[#C7D1EE] bg-white text-sm" />
            </div>
          )}

          {field.type === "SELECT" && <ChoicesEditor field={field} editable={editable} onChange={(options) => onUpdate({ options })} />}

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#F5F8FF] px-3 py-2.5">
            <label className="flex items-center gap-2.5 text-xs font-semibold text-neutral-700">
              <Switch checked={field.required} onCheckedChange={(value) => onUpdate({ required: value })} disabled={!editable || locked} aria-label="Required" />
              Required
              {locked && <span className="text-[11px] font-normal text-neutral-400">always on</span>}
            </label>
            {!locked && (
              <label className="flex items-center gap-2 text-xs text-neutral-600">
                <span className="font-semibold">Type</span>
                <select
                  value={field.type}
                  disabled={!editable || protectedKey}
                  onChange={(event) => onChangeType(event.target.value as LeadFormField["type"])}
                  className="h-8 rounded-lg border border-[#C7D1EE] bg-white px-2 text-xs"
                >
                  {CHANGEABLE.map((type) => <option key={type} value={type}>{KIND_META[type].label}</option>)}
                </select>
              </label>
            )}
          </div>

          {(field.type === "SELECT" || field.type === "CHECKBOX") && <FollowUps field={field} fields={fields} editable={editable} onAdd={(value) => onAddFollowUp(field, value)} onSelect={onSelectOther} />}
          {!protectedKey && <ConditionEditor field={field} fields={fields} editable={editable} onChange={(showWhen) => onUpdate({ showWhen })} />}

          {editable && (
            <div className="flex items-center justify-between border-t border-[#E7EDFA] pt-3">
              <span className="text-[11px] text-neutral-400">Question {index + 1} of {fields.length}</span>
              <div className="flex items-center gap-1">
                {!protectedKey && <Button type="button" variant="ghost" size="sm" onClick={onDuplicate} className="h-8 rounded-lg px-2.5 text-xs"><Copy className="mr-1.5 size-3.5" /> Duplicate</Button>}
                {!locked && !protectedKey && <Button type="button" variant="ghost" size="sm" onClick={onDelete} className="h-8 rounded-lg px-2.5 text-xs text-red-600 hover:bg-red-50 hover:text-red-700"><Trash2 className="mr-1.5 size-3.5" /> Delete</Button>}
                {field.key === "consent" && kind !== "SIGNUP" && <Button type="button" variant="ghost" size="sm" onClick={onDelete} className="h-8 rounded-lg px-2.5 text-xs text-red-600 hover:bg-red-50 hover:text-red-700"><Trash2 className="mr-1.5 size-3.5" /> Delete</Button>}
              </div>
            </div>
          )}
        </div>
      )}
    </li>
  )
}

/** The choices of a dropdown, one row each, so adding, fixing or removing one never means editing a block of text. */
function ChoicesEditor({ field, editable, onChange }: { field: LeadFormField; editable: boolean; onChange: (options: string[]) => void }) {
  const options = field.options
  const refs = React.useRef<(HTMLInputElement | null)[]>([])
  const [focusLast, setFocusLast] = React.useState(false)
  React.useEffect(() => {
    if (focusLast) { refs.current[options.length - 1]?.focus(); setFocusLast(false) }
  }, [focusLast, options.length])
  const set = (index: number, value: string) => onChange(options.map((option, position) => (position === index ? value : option)))
  const add = () => { if (options.length < 20) { onChange([...options, `Option ${options.length + 1}`]); setFocusLast(true) } }
  return (
    <div className="space-y-2">
      <Label className="text-[11px] font-semibold text-neutral-600">Choices</Label>
      <ul className="space-y-1.5">
        {options.map((option, index) => (
          <li key={index} className="flex items-center gap-1.5">
            <span className="size-3.5 shrink-0 rounded-full border-2 border-[#C7D1EE]" aria-hidden />
            <Input
              ref={(element) => { refs.current[index] = element }}
              value={option}
              maxLength={80}
              aria-label={`Choice ${index + 1}`}
              disabled={!editable}
              onChange={(event) => set(index, event.target.value)}
              onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); add() } }}
              className="h-9 rounded-lg border-[#DCE3F5] bg-white text-xs"
            />
            <button
              type="button"
              disabled={!editable || options.length <= 2}
              onClick={() => onChange(options.filter((_, position) => position !== index))}
              aria-label={`Remove choice ${index + 1}`}
              className="rounded-md p-1.5 text-neutral-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30"
            >
              <X className="size-4" />
            </button>
          </li>
        ))}
      </ul>
      <div className="flex items-center justify-between">
        <Button type="button" variant="ghost" size="sm" disabled={!editable || options.length >= 20} onClick={add} className="h-8 rounded-lg px-2 text-xs font-semibold text-brand hover:bg-[#ECF1FF]"><Plus className="mr-1 size-3.5" /> Add a choice</Button>
        <span className="text-[11px] text-neutral-400">At least 2. Press Enter for the next one.</span>
      </div>
    </div>
  )
}

/** Buttons that add a follow-up question for each answer, so "if Yes, ask this; if No, ask that" takes one click. */
function FollowUps({ field, fields, editable, onAdd, onSelect }: { field: LeadFormField; fields: LeadFormField[]; editable: boolean; onAdd: (value: string) => void; onSelect: (id: string) => void }) {
  const choices = optionsFor(field)
  if (choices.length < 2) return null
  return (
    <div className="space-y-3 rounded-xl border border-[#DCE3F5] bg-[#F8FAFF] p-3.5">
      <div>
        <p className="text-xs font-bold text-foreground">Follow-up questions</p>
        <p className="mt-0.5 text-[11px] leading-snug text-neutral-500">Ask something different depending on the answer. Each one shows only for that answer.</p>
      </div>
      {choices.map((choice) => {
        const dependents = fields.filter((item) => item.showWhen?.fieldKey === field.key && item.showWhen.value === choice.value)
        return (
          <div key={choice.value} className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <p className="min-w-0 truncate text-xs font-semibold text-neutral-800">If “{choice.label}”</p>
              <Button type="button" size="sm" variant="outline" disabled={!editable || fields.length >= MAX_QUESTIONS} onClick={() => onAdd(choice.value)} className="h-7 shrink-0 rounded-lg border-[#C7D1EE] bg-white px-2.5 text-[11px]">
                <Plus className="mr-1 size-3" />Add question
              </Button>
            </div>
            {dependents.length > 0 && (
              <ul className="space-y-1">
                {dependents.map((item) => (
                  <li key={item.id}>
                    <button type="button" onClick={() => onSelect(item.id)} className="flex w-full items-center gap-1.5 rounded-lg border border-[#DCE3F5] bg-white px-2.5 py-1.5 text-left text-[11px] font-semibold text-neutral-700 hover:border-brand/40">
                      <CornerDownRight className="size-3 text-brand" />
                      <span className="truncate">{item.label || "Untitled question"}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )
      })}
    </div>
  )
}

/** "Show this question only if [question] is [answer]". The other question must come earlier in the form. */
function ConditionEditor({ field, fields, editable, onChange }: { field: LeadFormField; fields: LeadFormField[]; editable: boolean; onChange: (value: LeadFormField["showWhen"]) => void }) {
  const index = fields.findIndex((item) => item.id === field.id)
  const sources = fields.slice(0, index).filter((item) => (item.type === "SELECT" || item.type === "CHECKBOX") && optionsFor(item).length >= 2)
  const condition = field.showWhen ?? null
  const source = condition ? fields.find((item) => item.key === condition.fieldKey) : undefined
  const select = "h-9 w-full rounded-lg border border-[#C7D1EE] bg-white px-3 text-xs"
  return (
    <div className="space-y-3 rounded-xl border border-[#DCE3F5] p-3.5">
      <label className="flex items-start gap-2.5 text-xs font-semibold text-neutral-800">
        <Switch
          checked={!!condition}
          disabled={!editable || sources.length === 0}
          aria-label="Show only for certain answers"
          onCheckedChange={(value) => {
            if (!value) return onChange(null)
            const first = sources[0]
            onChange({ fieldKey: first.key, operator: "EQUALS", value: optionsFor(first)[0].value })
          }}
          className="mt-0.5"
        />
        <span>
          Show only for certain answers
          <span className="block text-[11px] font-normal text-neutral-500">
            {sources.length === 0
              ? "Put a Dropdown, Yes / No or Checkbox question above this one first. Its answer can then decide whether this question appears."
              : "Choose which earlier answer makes this question appear."}
          </span>
        </span>
      </label>
      {condition && source && (
        <div className="grid gap-2">
          <select
            aria-label="Depends on question"
            value={condition.fieldKey}
            disabled={!editable}
            onChange={(event) => {
              const next = fields.find((item) => item.key === event.target.value)!
              onChange({ fieldKey: next.key, operator: condition.operator, value: optionsFor(next)[0].value })
            }}
            className={select}
          >
            {sources.map((item) => <option key={item.id} value={item.key}>{item.label || "Untitled question"}</option>)}
          </select>
          <div className="grid grid-cols-[100px_1fr] gap-2">
            <select aria-label="Condition" value={condition.operator} disabled={!editable} onChange={(event) => onChange({ ...condition, operator: event.target.value as "EQUALS" | "NOT_EQUALS" })} className={select}>
              <option value="EQUALS">is</option>
              <option value="NOT_EQUALS">is not</option>
            </select>
            <select aria-label="Answer" value={condition.value} disabled={!editable} onChange={(event) => onChange({ ...condition, value: event.target.value })} className={select}>
              {optionsFor(source).map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </div>
        </div>
      )}
    </div>
  )
}
