"use client"

import { Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { CONDITION_FIELDS, MAX_CONDITION_RULES, conditionConfigSchema, defaultRule, ruleProblem, type ConditionConfig, type ConditionRule } from "@/lib/journeys/conditions"
import { useLookups } from "@/components/journeys/builder/lookups"
import { BARRIERS } from "@/lib/stock-alert-whatsapp"

const OPS: Record<string, { value: string; label: string }[]> = {
  stage: [{ value: "in", label: "is one of" }, { value: "not_in", label: "is not one of" }],
  source: [{ value: "in", label: "is one of" }, { value: "not_in", label: "is not one of" }],
  pipeline: [{ value: "in", label: "is one of" }, { value: "not_in", label: "is not one of" }],
  interest: [{ value: "in", label: "asked about any of" }, { value: "not_in", label: "asked about none of" }],
  purchased: [{ value: "in", label: "bought any of" }, { value: "not_in", label: "bought none of" }],
  barrier: [{ value: "in", label: "is one of" }, { value: "not_in", label: "is not one of" }],
  assigned: [{ value: "set", label: "Yes" }, { value: "empty", label: "No" }],
  phone: [{ value: "set", label: "Yes" }, { value: "empty", label: "No" }],
  email: [{ value: "contains", label: "contains" }, { value: "not_contains", label: "does not contain" }],
  value: [{ value: "gt", label: "is more than" }, { value: "lt", label: "is less than" }, { value: "eq", label: "equals" }],
  clicked: [{ value: "true", label: "Yes" }, { value: "false", label: "No" }],
  click_count: [{ value: "gte", label: "at least" }],
  link_opened: [{ value: "true", label: "Yes" }, { value: "false", label: "No" }],
  visited_site: [{ value: "true", label: "Yes" }, { value: "false", label: "No" }],
  replied: [{ value: "true", label: "Yes" }, { value: "false", label: "No" }],
  data: [{ value: "equals", label: "equals" }, { value: "contains", label: "contains" }, { value: "set", label: "is filled in" }, { value: "empty", label: "is empty" }],
}

export function MultiPick({ options, selected, onChange, label }: { options: { id: string; name: string; hint?: string }[]; selected: string[]; onChange: (values: string[]) => void; label: string }) {
  if (!options.length) return <p className="text-[11px] text-neutral-500">No {label} yet.</p>
  return <div className="max-h-32 space-y-0.5 overflow-y-auto rounded-lg border border-[#DCE3F5] bg-white p-1.5">{options.map((option) => <label key={option.id} className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-xs hover:bg-[#F5F8FF]"><Checkbox checked={selected.includes(option.id)} onCheckedChange={(checked) => onChange(checked === true ? [...selected, option.id] : selected.filter((id) => id !== option.id))} /><span className="truncate">{option.name}</span>{option.hint && <span className="ml-auto shrink-0 text-[10px] text-neutral-400">{option.hint}</span>}</label>)}</div>
}

export function ConditionEditor({ config, onChange, intro = "A lead goes down “Yes” when", footer = "Checked at the moment the lead reaches this step. If a rule can’t be evaluated, the lead goes down “No”." }: { config: Record<string, unknown>; onChange: (config: Record<string, unknown>) => void; intro?: string; footer?: string }) {
  const lookups = useLookups()
  const parsed = conditionConfigSchema.safeParse(config)
  const value: ConditionConfig = parsed.success ? parsed.data : { match: "all", rules: [] }
  const set = (next: ConditionConfig) => onChange(next)
  const update = (index: number, rule: ConditionRule) => set({ ...value, rules: value.rules.map((item, i) => (i === index ? rule : item)) })

  return <div className="space-y-3">
    <div className="space-y-1.5"><span className="text-xs font-medium text-neutral-700">{intro}</span>
      <Select value={value.match} onValueChange={(match) => set({ ...value, match: match as "all" | "any" })}><SelectTrigger className="h-9 w-full rounded-xl text-sm" aria-label="Match mode"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">all rules match</SelectItem><SelectItem value="any">any rule matches</SelectItem></SelectContent></Select></div>
    <div className="space-y-2.5">{value.rules.map((rule, index) => {
      const problem = ruleProblem(rule)
      return <div key={index} className="space-y-2 rounded-xl border border-[#DCE3F5] bg-[#F5F8FF] p-2.5">
        <div className="flex items-center gap-1.5">
          <Select value={rule.field} onValueChange={(field) => update(index, defaultRule(field as ConditionRule["field"]))}><SelectTrigger className="h-8 flex-1 rounded-lg bg-white text-xs" aria-label="Rule field"><SelectValue /></SelectTrigger><SelectContent>{CONDITION_FIELDS.map((item) => <SelectItem key={item.field} value={item.field}>{item.label}</SelectItem>)}</SelectContent></Select>
          <Button type="button" variant="ghost" size="icon" className="size-8 shrink-0 text-red-600 hover:bg-red-50" aria-label="Remove rule" onClick={() => set({ ...value, rules: value.rules.filter((_, i) => i !== index) })}><Trash2 className="size-3.5" /></Button>
        </div>
        <Select value={rule.op} onValueChange={(op) => update(index, { ...rule, op } as ConditionRule)}><SelectTrigger className="h-8 rounded-lg bg-white text-xs" aria-label="Rule operator"><SelectValue /></SelectTrigger><SelectContent>{OPS[rule.field].map((op) => <SelectItem key={op.value} value={op.value}>{op.label}</SelectItem>)}</SelectContent></Select>
        {rule.field === "stage" && <MultiPick label="stages" options={lookups.stages.map((stage) => ({ id: stage.id, name: stage.name, hint: stage.pipelineName }))} selected={rule.values} onChange={(values) => update(index, { ...rule, values })} />}
        {rule.field === "source" && <MultiPick label="sources" options={lookups.sources} selected={rule.values} onChange={(values) => update(index, { ...rule, values })} />}
        {rule.field === "pipeline" && <MultiPick label="pipelines" options={lookups.pipelines} selected={rule.values} onChange={(values) => update(index, { ...rule, values })} />}
        {rule.field === "purchased" && <MultiPick label="products" options={lookups.products} selected={rule.values} onChange={(values) => update(index, { ...rule, values })} />}
        {rule.field === "barrier" && <MultiPick label="reasons" options={BARRIERS.map((barrier) => ({ id: barrier.key, name: barrier.label }))} selected={rule.values} onChange={(values) => update(index, { ...rule, values })} />}
        {rule.field === "interest" && <MultiPick label="products" options={lookups.products} selected={rule.values} onChange={(values) => update(index, { ...rule, values })} />}
        {rule.field === "email" && <Input value={rule.text} maxLength={100} onChange={(e) => update(index, { ...rule, text: e.target.value })} placeholder="e.g. @gmail.com" className="h-8 rounded-lg bg-white text-xs" aria-label="Email text" />}
        {rule.field === "value" && <Input type="number" value={rule.number} onChange={(e) => update(index, { ...rule, number: Number(e.target.value) || 0 })} className="h-8 rounded-lg bg-white text-xs" aria-label="Deal value" />}
        {rule.field === "click_count" && <>
          <div className="flex items-center gap-2"><Input type="number" min={1} max={100} value={rule.number} onChange={(e) => update(index, { ...rule, number: Math.min(100, Math.max(1, Math.floor(Number(e.target.value)) || 1)) })} className="h-8 w-20 rounded-lg bg-white text-xs" aria-label="Number of clicks" /><span className="text-xs text-neutral-600">clicks</span></div>
          <Input value={rule.contains ?? ""} maxLength={200} onChange={(e) => update(index, { ...rule, contains: e.target.value || undefined })} placeholder="Only links containing… (optional, e.g. shop.example.com)" className="h-8 rounded-lg bg-white text-xs" aria-label="Only count links containing" />
        </>}
        {rule.field === "data" && <>
          <Input value={rule.key} maxLength={60} onChange={(e) => update(index, { ...rule, key: e.target.value })} placeholder="Field name, e.g. budget" className="h-8 rounded-lg bg-white text-xs" aria-label="Field name" />
          {(rule.op === "equals" || rule.op === "contains") && <Input value={rule.text ?? ""} maxLength={200} onChange={(e) => update(index, { ...rule, text: e.target.value })} placeholder="Value" className="h-8 rounded-lg bg-white text-xs" aria-label="Field value" />}
        </>}
        {problem && <p className="text-[11px] text-amber-700">{problem}</p>}
      </div>
    })}</div>
    <Button type="button" variant="outline" size="sm" disabled={value.rules.length >= MAX_CONDITION_RULES} onClick={() => set({ ...value, rules: [...value.rules, defaultRule("stage")] })} className="h-8 w-full rounded-lg text-xs"><Plus className="mr-1 size-3.5" />Add rule</Button>
    <p className="text-[11px] leading-snug text-neutral-500">{footer}</p>
  </div>
}
