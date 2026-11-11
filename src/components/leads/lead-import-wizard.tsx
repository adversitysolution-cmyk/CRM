"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, Loader2, Upload } from "lucide-react"
import { toast } from "sonner"
import { downloadCsv, readSpreadsheet } from "@/lib/client-sheet"
import { finishLeadImport, importLeadChunk, previewLeadImportChunk, startLeadImport, undoLeadImport, type PreviewRow } from "@/actions/lead-import"
import {
  IMPORT_CHUNK_SIZE,
  MAX_IMPORT_FILE_BYTES,
  MAX_IMPORT_ROWS,
  buildRecords,
  guessDetailType,
  guessTargets,
  type ColumnTarget,
} from "@/lib/lead-import"
import { CUSTOM_FIELD_TYPE_LABEL, type CustomFieldDef, type CustomFieldTypeName } from "@/lib/custom-fields"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

type Person = { id: string; name: string; title: string | null }
type Problem = { line: number; reason: string }
type Step = "upload" | "map" | "review" | "running" | "done"

const NONE = "none"
const selectClass = "h-9 rounded-xl border-[#C7D1EE] bg-white text-xs"

const STANDARD: { value: ColumnTarget; label: string }[] = [
  { value: "name", label: "Name" },
  { value: "phone", label: "Phone" },
  { value: "email", label: "Email" },
  { value: "notes", label: "Notes" },
  { value: "interest", label: "Product they asked about" },
]

export function LeadImportWizard({ fields, pipelines, assignees }: { fields: CustomFieldDef[]; pipelines: { id: string; name: string }[]; assignees: Person[] }) {
  const router = useRouter()
  const [step, setStep] = React.useState<Step>("upload")
  const [error, setError] = React.useState<string | null>(null)
  const [busy, setBusy] = React.useState(false)
  const [fileName, setFileName] = React.useState("")
  const [headers, setHeaders] = React.useState<string[]>([])
  const [rows, setRows] = React.useState<string[][]>([])
  const [targets, setTargets] = React.useState<ColumnTarget[]>([])
  const [newTypes, setNewTypes] = React.useState<Record<number, CustomFieldTypeName>>({})
  const [preview, setPreview] = React.useState<{ rows: (PreviewRow & { line: number; repeat: boolean })[]; progress: number } | null>(null)
  const [duplicates, setDuplicates] = React.useState<"skip" | "import">("skip")
  const [pipelineId, setPipelineId] = React.useState(NONE)
  const [assigneeId, setAssigneeId] = React.useState(NONE)
  const [progress, setProgress] = React.useState(0)
  const [result, setResult] = React.useState<{ importId: string; created: number; skipped: number; invalid: number; problems: Problem[] } | null>(null)
  const [undone, setUndone] = React.useState<string | null>(null)
  const importIdRef = React.useRef<string | null>(null)

  function reset() {
    setStep("upload"); setError(null); setFileName(""); setHeaders([]); setRows([]); setTargets([]); setNewTypes({})
    setPreview(null); setResult(null); setUndone(null); setProgress(0); importIdRef.current = null
  }

  async function onFile(file: File | undefined) {
    if (!file) return
    setError(null)
    if (file.size > MAX_IMPORT_FILE_BYTES) return setError("This file is over 5 MB. Split it into smaller files")
    setBusy(true)
    try {
      const all = await readSpreadsheet(file)
      if (all.length < 2) throw new Error("The file needs a heading row and at least one customer")
      if (all.length - 1 > MAX_IMPORT_ROWS) throw new Error(`This file has ${all.length - 1} rows. Import up to ${MAX_IMPORT_ROWS} at a time`)
      const [head, ...body] = all
      setFileName(file.name)
      setHeaders(head.map((cell, column) => cell || `Column ${column + 1}`))
      setRows(body)
      setTargets(guessTargets(head, fields))
      setNewTypes({})
      setStep("map")
    } catch (e) {
      setError(e instanceof Error ? e.message : "The file could not be read")
    } finally {
      setBusy(false)
    }
  }

  function setTarget(column: number, target: ColumnTarget) {
    setTargets((current) =>
      current.map((existing, index) => {
        if (index === column) return target
        // One column per standard field or detail: choosing it here frees it from the other column.
        return target !== "skip" && target !== "new" && existing === target ? "skip" : existing
      }),
    )
  }

  const hasContact = targets.some((target) => target === "name" || target === "phone" || target === "email")
  const newColumns = targets.flatMap((target, column) => (target === "new" ? [column] : []))
  const typeFor = (column: number) => newTypes[column] ?? guessDetailType(rows.map((row) => row[column] ?? ""))

  async function runPreview() {
    setError(null)
    setStep("review")
    setPreview({ rows: [], progress: 0 })
    const { records, lines } = buildRecords(rows, targets, (column) => `new_${column}`)
    const collected: (PreviewRow & { line: number; repeat: boolean })[] = []
    const seen = new Set<string>()
    for (let start = 0; start < records.length; start += IMPORT_CHUNK_SIZE) {
      const response = await previewLeadImportChunk(records.slice(start, start + IMPORT_CHUNK_SIZE))
      if (!response.ok || !response.data) {
        setError(response.ok ? "Could not check the file" : (response.message ?? "Could not check the file"))
        setStep("map")
        return
      }
      response.data.forEach((row, offset) => {
        // Repeats inside the file are found here; the server finds repeats of customers already on file.
        const repeat = row.status === "ok" && row.keys.some((key) => seen.has(key))
        if (row.status === "ok") row.keys.forEach((key) => seen.add(key))
        collected.push({ ...row, line: lines[start + offset], repeat })
      })
      setPreview({ rows: [...collected], progress: Math.round(((start + IMPORT_CHUNK_SIZE) / records.length) * 100) })
    }
    setPreview({ rows: collected, progress: 100 })
  }

  const counts = React.useMemo(() => {
    const list = preview?.rows ?? []
    const invalid = list.filter((row) => row.status === "invalid").length
    const existing = list.filter((row) => row.status === "existing").length
    const repeats = list.filter((row) => row.repeat).length
    const dropped = list.reduce((sum, row) => sum + row.dropped, 0)
    const skipped = duplicates === "skip" ? existing + repeats : 0
    return { total: list.length, invalid, existing, repeats, dropped, importing: list.length - invalid - skipped }
  }, [preview, duplicates])

  async function runImport() {
    setError(null)
    setStep("running")
    setProgress(0)
    const start = await startLeadImport({
      fileName,
      totalRows: rows.length,
      newDetails: newColumns.map((column) => ({ column, label: headers[column].slice(0, 60), type: typeFor(column) })),
    })
    if (!start.ok || !start.data) {
      setError(start.ok ? "Could not start the import" : (start.message ?? "Could not start the import"))
      setStep("review")
      return
    }
    importIdRef.current = start.data.importId
    const { records, lines } = buildRecords(rows, targets, (column) => start.data?.newKeys[column] ?? null)
    const totals = { created: 0, skipped: 0, invalid: 0 }
    const problems: Problem[] = []
    for (let from = 0; from < records.length; from += IMPORT_CHUNK_SIZE) {
      const response = await importLeadChunk({
        importId: start.data.importId,
        records: records.slice(from, from + IMPORT_CHUNK_SIZE),
        pipelineId: pipelineId === NONE ? null : pipelineId,
        assigneeId: assigneeId === NONE ? null : assigneeId,
        duplicates,
      })
      if (!response.ok || !response.data) {
        setError(`${response.ok ? "The import stopped" : (response.message ?? "The import stopped")}. ${totals.created} customers were added before it stopped. You can undo them below.`)
        setResult({ importId: start.data.importId, ...totals, problems })
        setStep("done")
        return
      }
      totals.created += response.data.created
      totals.skipped += response.data.skipped
      totals.invalid += response.data.invalid
      response.data.problems.forEach((problem) => problems.push({ line: lines[from + problem.index], reason: problem.reason }))
      setProgress(Math.round((Math.min(from + IMPORT_CHUNK_SIZE, records.length) / records.length) * 100))
    }
    await finishLeadImport(start.data.importId)
    setResult({ importId: start.data.importId, ...totals, problems })
    setStep("done")
    router.refresh()
  }

  async function undo() {
    if (!result) return
    setBusy(true)
    const response = await undoLeadImport(result.importId)
    setBusy(false)
    if (!response.ok) return toast.error(response.message ?? "Could not undo")
    setUndone(`Removed ${response.data?.removed ?? 0} customers${response.data?.kept ? `. ${response.data.kept} were kept because someone has already worked on them` : ""}.`)
    router.refresh()
  }

  function downloadProblems() {
    if (!result) return
    const escape = (cell: string) => `"${cell.replace(/"/g, '""')}"`
    const lines = result.problems.sort((a, b) => a.line - b.line).map((problem) => [String(problem.line), problem.reason, ...(rows[problem.line - 2] ?? [])].map(escape).join(","))
    downloadCsv("import-problems.csv", [["Row in file", "Problem", ...headers].map(escape).join(","), ...lines].join("\r\n"))
  }

  const problemsPreview = (preview?.rows ?? []).filter((row) => row.status === "invalid" || row.status === "existing" || row.repeat).slice(0, 12)

  return (
    <div className="space-y-6">
      <ol className="flex flex-wrap items-center gap-2 text-xs font-semibold">
        {(["upload", "map", "review", "done"] as const).map((item) => {
          const labels = { upload: "1  Choose file", map: "2  Match columns", review: "3  Review", done: "4  Done" }
          const current = step === "running" ? "review" : step
          const active = item === current
          return <li key={item} className={`rounded-full px-3 py-1 ${active ? "bg-brand text-white" : "bg-white text-neutral-500 ring-1 ring-[#DCE3F5]"}`}>{labels[item]}</li>
        })}
      </ol>

      {error && (
        <Alert variant="destructive" className="border-red-200 bg-red-50/80 text-xs text-red-800">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {step === "upload" && (
        <div className="space-y-4 rounded-2xl border border-[#DCE3F5] bg-white p-6 shadow-2xs">
          <label className="flex cursor-pointer flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-[#C7D1EE] bg-[#F8FAFF] px-6 py-12 text-center transition-colors hover:border-brand/50 hover:bg-[#F1F5FF]">
            {busy ? <Loader2 className="size-8 animate-spin text-brand" /> : <Upload className="size-8 text-brand" />}
            <span className="text-sm font-bold text-foreground">Choose an Excel or CSV file</span>
            <span className="text-xs text-neutral-500">Up to {MAX_IMPORT_ROWS.toLocaleString()} customers and 5 MB. The first row must be the column headings.</span>
            <input type="file" accept=".csv,.xlsx,.txt" className="sr-only" disabled={busy} onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = "" }} />
          </label>
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-neutral-600">
            <p>Using Google Sheets? Choose <strong>File, Download, Comma-separated values (.csv)</strong>, then upload that file here.</p>
            <Button type="button" variant="outline" onClick={() => downloadCsv("customers-template.csv", "Name,Phone,Email,Notes\r\nAsha Rao,98765 43210,asha@example.com,Asked about pricing\r\n")} className="h-9 rounded-xl border-[#C7D1EE] bg-white text-xs font-semibold hover:bg-[#ECF1FF]">
              <Download className="mr-1.5 size-3.5" /> Download a template
            </Button>
          </div>
        </div>
      )}

      {step === "map" && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs">
            <p className="flex items-center gap-2 text-sm font-bold text-foreground"><FileSpreadsheet className="size-4 text-brand" /> {fileName} <span className="text-xs font-medium text-neutral-500">{rows.length.toLocaleString()} rows</span></p>
            <p className="mt-1 text-xs text-neutral-600">Tell LeadHub what each column is. We guessed from the headings, so just fix anything that is wrong.</p>
          </div>
          <div className="overflow-x-auto rounded-2xl border border-[#DCE3F5] bg-white shadow-2xs">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead className="bg-[#F5F8FF] text-[11px] uppercase tracking-wide text-neutral-500">
                <tr><th className="px-4 py-2.5">Column in your file</th><th className="px-4 py-2.5">Examples</th><th className="px-4 py-2.5">Becomes</th></tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2FB]">
                {headers.map((header, column) => (
                  <tr key={column}>
                    <td className="px-4 py-3 font-semibold text-foreground">{header}</td>
                    <td className="max-w-[260px] truncate px-4 py-3 text-neutral-500">{rows.slice(0, 3).map((row) => row[column]).filter(Boolean).join("  ·  ") || "empty"}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <Select value={targets[column] ?? "skip"} onValueChange={(value) => setTarget(column, value as ColumnTarget)}>
                          <SelectTrigger aria-label={`What ${header} becomes`} className={`${selectClass} w-52`}><SelectValue /></SelectTrigger>
                          <SelectContent className="rounded-xl border-[#DCE3F5] bg-white">
                            <SelectItem value="skip" className="text-xs text-neutral-500">Do not import</SelectItem>
                            {STANDARD.map((item) => <SelectItem key={item.value} value={item.value} className="text-xs">{item.label}</SelectItem>)}
                            {fields.map((field) => <SelectItem key={field.key} value={`custom:${field.key}`} className="text-xs">Detail: {field.label}</SelectItem>)}
                            <SelectItem value="new" className="text-xs">New detail named “{header}”</SelectItem>
                          </SelectContent>
                        </Select>
                        {targets[column] === "new" && (
                          <Select value={typeFor(column)} onValueChange={(value) => setNewTypes((current) => ({ ...current, [column]: value as CustomFieldTypeName }))}>
                            <SelectTrigger aria-label={`Kind of answer for ${header}`} className={`${selectClass} w-36`}><SelectValue /></SelectTrigger>
                            <SelectContent className="rounded-xl border-[#DCE3F5] bg-white">
                              {(["TEXT", "NUMBER", "DATE"] as const).map((type) => <SelectItem key={type} value={type} className="text-xs">{CUSTOM_FIELD_TYPE_LABEL[type]}</SelectItem>)}
                            </SelectContent>
                          </Select>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!hasContact && <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-700"><AlertTriangle className="size-3.5" /> Match at least one column to Name, Phone or Email.</p>}
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={reset} className="rounded-xl border-[#C7D1EE] bg-white text-xs font-semibold hover:bg-[#ECF1FF]">Back</Button>
            <Button type="button" disabled={!hasContact} onClick={() => void runPreview()} className="rounded-xl bg-brand text-xs font-semibold text-white hover:bg-brand-700">Review import</Button>
          </div>
        </div>
      )}

      {step === "review" && preview && (
        <div className="space-y-4">
          {preview.progress < 100 ? (
            <div className="space-y-2 rounded-2xl border border-[#DCE3F5] bg-white p-6 shadow-2xs">
              <p className="text-sm font-bold text-foreground">Checking your file…</p>
              <Progress value={preview.progress} />
            </div>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-4">
                <Stat label="Will be added" value={counts.importing} tone="good" />
                <Stat label="Already customers" value={counts.existing} tone={counts.existing ? "warn" : "plain"} />
                <Stat label="Repeated in the file" value={counts.repeats} tone={counts.repeats ? "warn" : "plain"} />
                <Stat label="Have a problem" value={counts.invalid} tone={counts.invalid ? "bad" : "plain"} />
              </div>
              {counts.dropped > 0 && <p className="text-xs text-neutral-600">{counts.dropped} answers do not fit their extra detail (for example a word in a number column) and will be left blank.</p>}
              {problemsPreview.length > 0 && (
                <div className="rounded-2xl border border-[#DCE3F5] bg-white p-4 text-xs shadow-2xs">
                  <p className="mb-2 font-bold text-foreground">Rows that will not be added</p>
                  <ul className="space-y-1 text-neutral-600">
                    {problemsPreview.map((row) => (
                      <li key={row.line}>Row {row.line}: {row.status === "invalid" ? row.reason : row.repeat ? "Repeated in this file" : "Already a customer"}</li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="grid gap-4 rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs sm:grid-cols-3">
                <Option label="If a customer already exists">
                  <Select value={duplicates} onValueChange={(value) => setDuplicates(value as "skip" | "import")}>
                    <SelectTrigger className={selectClass}><SelectValue /></SelectTrigger>
                    <SelectContent className="rounded-xl border-[#DCE3F5] bg-white">
                      <SelectItem value="skip" className="text-xs">Skip them (recommended)</SelectItem>
                      <SelectItem value="import" className="text-xs">Add them again anyway</SelectItem>
                    </SelectContent>
                  </Select>
                </Option>
                <Option label="Add to pipeline">
                  <Select value={pipelineId} onValueChange={setPipelineId}>
                    <SelectTrigger className={selectClass}><SelectValue /></SelectTrigger>
                    <SelectContent className="rounded-xl border-[#DCE3F5] bg-white">
                      <SelectItem value={NONE} className="text-xs">Not yet (keep waiting)</SelectItem>
                      {pipelines.map((pipeline) => <SelectItem key={pipeline.id} value={pipeline.id} className="text-xs">{pipeline.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </Option>
                <Option label="Assign to">
                  <Select value={assigneeId} onValueChange={setAssigneeId}>
                    <SelectTrigger className={selectClass}><SelectValue /></SelectTrigger>
                    <SelectContent className="rounded-xl border-[#DCE3F5] bg-white">
                      <SelectItem value={NONE} className="text-xs">Unassigned</SelectItem>
                      {assignees.map((person) => <SelectItem key={person.id} value={person.id} className="text-xs">{person.name}{person.title ? ` (${person.title})` : ""}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </Option>
              </div>
              <p className="text-[11px] text-neutral-500">Imported customers do not start any automatic emails or follow-ups. You can undo the whole import afterwards.</p>
              <div className="flex gap-2">
                <Button type="button" variant="outline" onClick={() => setStep("map")} className="rounded-xl border-[#C7D1EE] bg-white text-xs font-semibold hover:bg-[#ECF1FF]">Back</Button>
                <Button type="button" disabled={counts.importing === 0} onClick={() => void runImport()} className="rounded-xl bg-brand text-xs font-semibold text-white hover:bg-brand-700">
                  Import {counts.importing.toLocaleString()} customers
                </Button>
              </div>
            </>
          )}
        </div>
      )}

      {step === "running" && (
        <div className="space-y-3 rounded-2xl border border-[#DCE3F5] bg-white p-6 shadow-2xs">
          <p className="flex items-center gap-2 text-sm font-bold text-foreground"><Loader2 className="size-4 animate-spin text-brand" /> Importing… keep this page open</p>
          <Progress value={progress} />
        </div>
      )}

      {step === "done" && result && (
        <div className="space-y-4 rounded-2xl border border-[#DCE3F5] bg-white p-6 shadow-2xs">
          <p className="flex items-center gap-2 text-base font-extrabold text-foreground"><CheckCircle2 className="size-5 text-emerald-600" /> {undone ? "Import undone" : `${result.created.toLocaleString()} customers added`}</p>
          {undone ? <p className="text-sm text-neutral-600">{undone}</p> : (
            <p className="text-sm text-neutral-600">{result.skipped.toLocaleString()} skipped as repeats, {result.invalid.toLocaleString()} rows had a problem.</p>
          )}
          <div className="flex flex-wrap gap-2">
            {!undone && <Button asChild className="rounded-xl bg-brand text-xs font-semibold text-white hover:bg-brand-700"><Link href="/dashboard/leads?source=imported">See the imported customers</Link></Button>}
            {result.problems.length > 0 && <Button type="button" variant="outline" onClick={downloadProblems} className="rounded-xl border-[#C7D1EE] bg-white text-xs font-semibold hover:bg-[#ECF1FF]"><Download className="mr-1.5 size-3.5" /> Download the rows that were not added</Button>}
            {!undone && result.created > 0 && <Button type="button" variant="outline" disabled={busy} onClick={() => void undo()} className="rounded-xl border-red-200 bg-white text-xs font-semibold text-red-700 hover:bg-red-50">{busy ? <Loader2 className="size-4 animate-spin" /> : "Undo this import"}</Button>}
            <Button type="button" variant="ghost" onClick={reset} className="rounded-xl text-xs font-semibold">Import another file</Button>
          </div>
        </div>
      )}
    </div>
  )
}

function Stat({ label, value, tone }: { label: string; value: number; tone: "good" | "warn" | "bad" | "plain" }) {
  const color = { good: "text-emerald-700", warn: "text-amber-700", bad: "text-red-700", plain: "text-neutral-500" }[tone]
  return (
    <div className="rounded-2xl border border-[#DCE3F5] bg-white p-4 shadow-2xs">
      <p className={`text-2xl font-extrabold tabular-nums ${color}`}>{value.toLocaleString()}</p>
      <p className="mt-0.5 text-[11px] font-semibold text-neutral-500">{label}</p>
    </div>
  )
}

function Option({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <p className="text-xs font-semibold text-neutral-700">{label}</p>
      {children}
    </div>
  )
}
