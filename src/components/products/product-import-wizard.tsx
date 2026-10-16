"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, Loader2, Upload } from "lucide-react"
import { finishProductImport, importProductChunk, previewProductImportChunk, startProductImport, type ProductPreviewRow } from "@/actions/product-import"
import { downloadCsv, readSpreadsheet } from "@/lib/client-sheet"
import {
  MAX_PRODUCT_IMPORT_ROWS,
  PRODUCT_IMPORT_CHUNK,
  buildProductRecords,
  guessProductColumns,
  guessProductDetailKind,
  type ImportAction,
  type MatchBy,
  type ProductColumn,
  type ProductImportSettings,
  type StockMode,
} from "@/lib/product-import"
import { CUSTOM_FIELD_TYPE_LABEL, type CustomFieldTypeName } from "@/lib/custom-fields"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Progress } from "@/components/ui/progress"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

type Problem = { line: number; reason: string }
type Step = "upload" | "action" | "map" | "review" | "running" | "done"
type PreviewItem = ProductPreviewRow & { line: number; repeat: boolean }

const MAX_FILE_BYTES = 5 * 1024 * 1024
const selectClass = "h-9 rounded-xl border-[#C7D1EE] bg-white text-xs"

const COLUMN_LABEL: Record<ProductColumn, string> = {
  skip: "Do not import",
  name: "Product name",
  type: "Type (the kind of product)",
  description: "Description",
  url: "Link to the product page",
  price: "Price",
  sku: "SKU / code",
  stock: "Stock",
  lowStock: "Low stock level",
  option: "Option (changes between versions, like size or colour)",
  detail: "Detail (same for every version, like material or brand)",
}

const TEMPLATE =
  "Product Name,Type,Option 1,Option 2,SKU,Price,Stock\r\n" +
  "Example Product,Example Type,Value A,Value 1,SKU-001,1000,10\r\n" +
  "Example Product,Example Type,Value B,Value 1,SKU-002,1200,5\r\n" +
  "Another Product,,,,SKU-003,500,20\r\n"

export function ProductImportWizard({ types }: { types: string[] }) {
  const router = useRouter()
  const [step, setStep] = React.useState<Step>("upload")
  const [error, setError] = React.useState<string | null>(null)
  const [busy, setBusy] = React.useState(false)
  const [fileName, setFileName] = React.useState("")
  const [headers, setHeaders] = React.useState<string[]>([])
  const [rows, setRows] = React.useState<string[][]>([])
  const [targets, setTargets] = React.useState<ProductColumn[]>([])
  const [kinds, setKinds] = React.useState<Record<number, CustomFieldTypeName>>({})
  const [action, setAction] = React.useState<ImportAction>("both")
  const [matchBy, setMatchBy] = React.useState<MatchBy>("name")
  const [stockMode, setStockMode] = React.useState<StockMode>("set")
  const [keepBlanks, setKeepBlanks] = React.useState(true)
  const [fixedType, setFixedType] = React.useState("")
  const [preview, setPreview] = React.useState<{ items: PreviewItem[]; progress: number } | null>(null)
  const [progress, setProgress] = React.useState(0)
  const [result, setResult] = React.useState<{ productsCreated: number; versionsCreated: number; versionsUpdated: number; stockChanges: number; skipped: number; invalid: number; problems: Problem[] } | null>(null)

  const kindFor = (column: number) => kinds[column] ?? guessProductDetailKind(rows.map((row) => row[column] ?? ""))
  const settings = React.useMemo((): ProductImportSettings => ({
    action,
    matchBy,
    stockMode,
    keepBlanks,
    fixedType: fixedType.trim() || null,
    detailKinds: Object.fromEntries(targets.flatMap((target, column) => (target === "detail" ? [[headers[column], kinds[column] ?? guessProductDetailKind(rows.map((row) => row[column] ?? ""))] as const] : []))),
  }), [action, matchBy, stockMode, keepBlanks, fixedType, targets, headers, kinds, rows])

  function reset() {
    setStep("upload"); setError(null); setFileName(""); setHeaders([]); setRows([]); setTargets([]); setKinds({})
    setPreview(null); setResult(null); setProgress(0)
  }

  async function onFile(file: File | undefined) {
    if (!file) return
    setError(null)
    if (file.size > MAX_FILE_BYTES) return setError("This file is over 5 MB. Split it into smaller files")
    setBusy(true)
    try {
      const all = await readSpreadsheet(file)
      if (all.length < 2) throw new Error("The file needs a heading row and at least one product")
      if (all.length - 1 > MAX_PRODUCT_IMPORT_ROWS) throw new Error(`This file has ${all.length - 1} rows. Import up to ${MAX_PRODUCT_IMPORT_ROWS} at a time`)
      const [head, ...body] = all
      const names = head.map((cell, column) => cell || `Column ${column + 1}`)
      setFileName(file.name)
      setHeaders(names)
      setRows(body)
      setTargets(guessProductColumns(names))
      setKinds({})
      setStep("action")
    } catch (e) {
      setError(e instanceof Error ? e.message : "The file could not be read")
    } finally {
      setBusy(false)
    }
  }

  function setTarget(column: number, target: ProductColumn) {
    setTargets((current) =>
      current.map((existing, index) => {
        if (index === column) return target
        // One column per standard field; options and details can be many.
        return target !== "skip" && target !== "option" && target !== "detail" && existing === target ? "skip" : existing
      }),
    )
  }

  const has = (target: ProductColumn) => targets.includes(target)
  const canContinue = has("name") && (matchBy !== "sku" || has("sku"))
  const stockMapped = has("stock")

  async function runPreview() {
    setError(null)
    setStep("review")
    setPreview({ items: [], progress: 0 })
    const { records, lines } = buildProductRecords(rows, targets, headers)
    const items: PreviewItem[] = []
    const seen = new Set<string>()
    for (let start = 0; start < records.length; start += PRODUCT_IMPORT_CHUNK) {
      const response = await previewProductImportChunk({ settings, records: records.slice(start, start + PRODUCT_IMPORT_CHUNK) })
      if (!response.ok || !response.data) {
        setError(response.ok ? "Could not check the file" : (response.message ?? "Could not check the file"))
        setStep("map")
        return
      }
      response.data.forEach((row, offset) => {
        const active = row.status === "new" || row.status === "version" || row.status === "update"
        // A row that repeats an earlier row in this file is left out, so stock is never counted twice.
        const repeat = active && row.key !== null && seen.has(row.key)
        if (active && row.key) seen.add(row.key)
        items.push({ ...row, line: lines[start + offset], repeat })
      })
      setPreview({ items: [...items], progress: Math.round((Math.min(start + PRODUCT_IMPORT_CHUNK, records.length) / records.length) * 100) })
    }
    setPreview({ items, progress: 100 })
  }

  const counts = React.useMemo(() => {
    const list = preview?.items ?? []
    const active = list.filter((item) => !item.repeat)
    return {
      total: list.length,
      newProducts: active.filter((item) => item.status === "new").length,
      newVersions: active.filter((item) => item.status === "version").length,
      updates: active.filter((item) => item.status === "update").length,
      skipped: list.filter((item) => item.status === "skip").length,
      repeats: list.filter((item) => item.repeat).length,
      invalid: list.filter((item) => item.status === "invalid").length,
      stock: active.filter((item) => item.stock && (item.status === "new" || item.status === "version" || item.status === "update")).length,
    }
  }, [preview])
  const willChange = counts.newProducts + counts.newVersions + counts.updates

  async function runImport() {
    setError(null)
    setStep("running")
    setProgress(0)
    const start = await startProductImport({ fileName, totalRows: rows.length, settings })
    if (!start.ok || !start.data) {
      setError(start.ok ? "Could not start the import" : (start.message ?? "Could not start the import"))
      setStep("review")
      return
    }
    const { records, lines } = buildProductRecords(rows, targets, headers)
    // Rows repeated in the file are left out (the preview already marked them).
    const skip = new Set((preview?.items ?? []).filter((item) => item.repeat).map((item) => item.line))
    const send = records.map((record, index) => ({ record, line: lines[index] })).filter((item) => !skip.has(item.line))
    const totals = { productsCreated: 0, versionsCreated: 0, versionsUpdated: 0, stockChanges: 0, skipped: skip.size, invalid: 0 }
    const problems: Problem[] = [...skip].map((line) => ({ line, reason: "Repeated in this file, skipped" }))
    for (let from = 0; from < send.length; from += PRODUCT_IMPORT_CHUNK) {
      const batch = send.slice(from, from + PRODUCT_IMPORT_CHUNK)
      const response = await importProductChunk({ importId: start.data.importId, settings, records: batch.map((item) => item.record) })
      if (!response.ok || !response.data) {
        setError(`${response.ok ? "The import stopped" : (response.message ?? "The import stopped")}. Rows before this point were saved; the stock history shows each change.`)
        setResult({ ...totals, problems })
        setStep("done")
        return
      }
      const data = response.data
      totals.productsCreated += data.productsCreated
      totals.versionsCreated += data.versionsCreated
      totals.versionsUpdated += data.versionsUpdated
      totals.stockChanges += data.stockChanges
      totals.skipped += data.skipped
      totals.invalid += data.invalid
      data.problems.forEach((problem) => problems.push({ line: batch[problem.index].line, reason: problem.reason }))
      setProgress(Math.round((Math.min(from + PRODUCT_IMPORT_CHUNK, send.length) / Math.max(1, send.length)) * 100))
    }
    await finishProductImport(start.data.importId)
    setResult({ ...totals, problems })
    setStep("done")
    router.refresh()
  }

  function downloadProblems() {
    if (!result) return
    const escape = (cell: string) => `"${cell.replace(/"/g, '""')}"`
    const lines = [...result.problems].sort((a, b) => a.line - b.line).map((problem) => [String(problem.line), problem.reason, ...(rows[problem.line - 2] ?? [])].map(escape).join(","))
    downloadCsv("product-import-notes.csv", [["Row in file", "Note", ...headers].map(escape).join(","), ...lines].join("\r\n"))
  }

  const problemList = (preview?.items ?? []).filter((item) => item.status === "invalid" || item.status === "skip" || item.repeat).slice(0, 12)
  const steps = [["upload", "1  Upload"], ["action", "2  Choose action"], ["map", "3  Match columns"], ["review", "4  Review"]] as const
  const currentStep = step === "running" || step === "done" ? "review" : step

  return (
    <div className="space-y-6">
      <ol className="flex flex-wrap items-center gap-2 text-xs font-semibold">
        {steps.map(([id, label]) => (
          <li key={id} className={`rounded-full px-3 py-1 ${id === currentStep ? "bg-brand text-white" : "bg-white text-neutral-500 ring-1 ring-[#DCE3F5]"}`}>{label}</li>
        ))}
      </ol>

      {error && (
        <Alert variant="destructive" className="border-red-200 bg-red-50/80 text-xs text-red-800">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {step === "upload" && (
        <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          <div className="space-y-4 rounded-2xl border border-[#DCE3F5] bg-white p-6 shadow-2xs">
            <label className="flex cursor-pointer flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-[#C7D1EE] bg-[#F8FAFF] px-6 py-12 text-center transition-colors hover:border-brand/50 hover:bg-[#F1F5FF]">
              {busy ? <Loader2 className="size-8 animate-spin text-brand" /> : <Upload className="size-8 text-brand" />}
              <span className="text-sm font-bold text-foreground">Choose an Excel or CSV file</span>
              <span className="text-xs text-neutral-500">The file is read in your browser. Nothing is saved until you review it.</span>
              <input type="file" accept=".csv,.xlsx,.txt" className="sr-only" disabled={busy} onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = "" }} />
            </label>
            <Button type="button" variant="outline" onClick={() => downloadCsv("products-template.csv", TEMPLATE)} className="h-9 rounded-xl border-[#C7D1EE] bg-white text-xs font-semibold hover:bg-[#ECF1FF]">
              <Download className="mr-1.5 size-3.5" /> Download a sample file
            </Button>
          </div>
          <div className="space-y-3 rounded-2xl border border-[#DCE3F5] bg-[#F8FAFF] p-6 text-xs leading-relaxed text-neutral-700">
            <p className="text-sm font-bold text-foreground">Before you upload</p>
            <ul className="list-disc space-y-2 pl-4">
              <li><strong>Product name</strong> is required. Rows without it are skipped.</li>
              <li>The first row must be the column headings.</li>
              <li><strong>One row is one version.</strong> If a product comes in several versions, such as sizes or colours, write one row for each version with the same product name.</li>
              <li>Up to {MAX_PRODUCT_IMPORT_ROWS.toLocaleString()} rows and 5 MB per file. Excel (.xlsx) and CSV work. Using Google Sheets? Download it as CSV first.</li>
              <li>Photos are added on each product afterwards.</li>
            </ul>
          </div>
        </div>
      )}

      {step === "action" && (
        <div className="space-y-5 rounded-2xl border border-[#DCE3F5] bg-white p-6 shadow-2xs">
          <p className="flex items-center gap-2 text-sm font-bold text-foreground"><FileSpreadsheet className="size-4 text-brand" /> {fileName} <span className="text-xs font-medium text-neutral-500">{rows.length.toLocaleString()} rows</span></p>

          <fieldset className="space-y-2">
            <legend className="mb-1 text-sm font-bold text-foreground">What should happen with the rows?</legend>
            {([["add", "Add new products only", "Rows for products you already have are skipped."], ["update", "Update existing products only", "Rows for products you do not have yet are skipped."], ["both", "Both", "Add what is new and update what exists. Recommended."]] as const).map(([value, label, hint]) => (
              <label key={value} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 ${action === value ? "border-brand bg-[#F5F8FF]" : "border-[#E5EBFA]"}`}>
                <input type="radio" name="action" checked={action === value} onChange={() => setAction(value)} className="mt-1 accent-[#1212C8]" />
                <span><span className="block text-sm font-semibold text-foreground">{label}</span><span className="text-[11px] text-neutral-500">{hint}</span></span>
              </label>
            ))}
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-neutral-700">Find existing products by</p>
              <Select value={matchBy} onValueChange={(value) => setMatchBy(value as MatchBy)}>
                <SelectTrigger className={selectClass}><SelectValue /></SelectTrigger>
                <SelectContent className="rounded-xl border-[#DCE3F5] bg-white">
                  <SelectItem value="name" className="text-xs">Product name and options</SelectItem>
                  <SelectItem value="sku" className="text-xs">SKU / code</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-neutral-700">The stock numbers in the file are</p>
              <Select value={stockMode} onValueChange={(value) => setStockMode(value as StockMode)}>
                <SelectTrigger className={selectClass}><SelectValue /></SelectTrigger>
                <SelectContent className="rounded-xl border-[#DCE3F5] bg-white">
                  <SelectItem value="set" className="text-xs">The count on the shelf now</SelectItem>
                  <SelectItem value="add" className="text-xs">New stock to add to what I have</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-xs text-neutral-700">
            <input type="checkbox" checked={keepBlanks} onChange={(e) => setKeepBlanks(e.target.checked)} className="accent-[#1212C8]" />
            Do not clear existing prices, SKUs or descriptions when a cell is blank
          </label>
          <p className="text-[11px] text-neutral-500">Every stock change is saved in the product&apos;s stock history, with this file&apos;s name as the note.</p>
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={reset} className="rounded-xl border-[#C7D1EE] bg-white text-xs font-semibold hover:bg-[#ECF1FF]">Back</Button>
            <Button type="button" onClick={() => setStep("map")} className="rounded-xl bg-brand text-xs font-semibold text-white hover:bg-brand-700">Next</Button>
          </div>
        </div>
      )}

      {step === "map" && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs">
            <p className="text-sm font-bold text-foreground">Match your columns</p>
            <p className="mt-1 text-xs text-neutral-600">We guessed from the headings. A column that changes between versions, like Size or Colour, should be an <strong>Option</strong>. A fact that is the same for every version, like Material or Brand, should be a <strong>Detail</strong>.</p>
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
                    <td className="max-w-[240px] truncate px-4 py-3 text-neutral-500">{rows.slice(0, 3).map((row) => row[column]).filter(Boolean).join("  ·  ") || "empty"}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <Select value={targets[column] ?? "skip"} onValueChange={(value) => setTarget(column, value as ProductColumn)}>
                          <SelectTrigger aria-label={`What ${header} becomes`} className={`${selectClass} w-64`}><SelectValue /></SelectTrigger>
                          <SelectContent className="rounded-xl border-[#DCE3F5] bg-white">
                            {(Object.keys(COLUMN_LABEL) as ProductColumn[]).map((value) => <SelectItem key={value} value={value} className="text-xs">{COLUMN_LABEL[value]}</SelectItem>)}
                          </SelectContent>
                        </Select>
                        {targets[column] === "detail" && (
                          <Select value={kindFor(column)} onValueChange={(value) => setKinds((current) => ({ ...current, [column]: value as CustomFieldTypeName }))}>
                            <SelectTrigger aria-label={`Kind of answer for ${header}`} className={`${selectClass} w-32`}><SelectValue /></SelectTrigger>
                            <SelectContent className="rounded-xl border-[#DCE3F5] bg-white">
                              {(["TEXT", "NUMBER", "DATE"] as const).map((kind) => <SelectItem key={kind} value={kind} className="text-xs">{CUSTOM_FIELD_TYPE_LABEL[kind]}</SelectItem>)}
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

          <div className="space-y-1.5 rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs">
            <p className="text-xs font-semibold text-neutral-700">Type for rows that do not have one {has("type") ? "(optional)" : ""}</p>
            <Input value={fixedType} onChange={(e) => setFixedType(e.target.value)} list="import-types" placeholder="For example: the kind of product" maxLength={60} className="h-9 max-w-xs rounded-xl border-[#C7D1EE] bg-white text-xs" />
            <datalist id="import-types">{types.map((type) => <option key={type} value={type} />)}</datalist>
            <p className="text-[11px] text-neutral-500">Options and details belong to a type. If the type does not exist yet, it is created.</p>
          </div>

          {!has("name") && <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-700"><AlertTriangle className="size-3.5" /> Match one column to Product name.</p>}
          {matchBy === "sku" && !has("sku") && <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-700"><AlertTriangle className="size-3.5" /> You chose to find products by SKU, so match a column to SKU / code.</p>}
          {!stockMapped && <p className="text-[11px] text-neutral-500">No Stock column is matched, so stock will not change.</p>}
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={() => setStep("action")} className="rounded-xl border-[#C7D1EE] bg-white text-xs font-semibold hover:bg-[#ECF1FF]">Previous</Button>
            <Button type="button" disabled={!canContinue} onClick={() => void runPreview()} className="rounded-xl bg-brand text-xs font-semibold text-white hover:bg-brand-700">Review import</Button>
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
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Stat label="New products" value={counts.newProducts} tone="good" />
                <Stat label="New versions of products you have" value={counts.newVersions} tone="good" />
                <Stat label="Existing versions updated" value={counts.updates} tone="good" />
                <Stat label="Stock changes" value={counts.stock} tone="plain" />
                <Stat label="Skipped" value={counts.skipped} tone={counts.skipped ? "warn" : "plain"} />
                <Stat label="Repeated in the file" value={counts.repeats} tone={counts.repeats ? "warn" : "plain"} />
                <Stat label="Have a problem" value={counts.invalid} tone={counts.invalid ? "bad" : "plain"} />
              </div>
              {problemList.length > 0 && (
                <div className="rounded-2xl border border-[#DCE3F5] bg-white p-4 text-xs shadow-2xs">
                  <p className="mb-2 font-bold text-foreground">Rows that will not be saved</p>
                  <ul className="space-y-1 text-neutral-600">
                    {problemList.map((item) => <li key={item.line}>Row {item.line}: {item.status === "invalid" || item.status === "skip" ? item.reason : "Repeated in this file"}</li>)}
                  </ul>
                </div>
              )}
              <p className="text-[11px] text-neutral-500">
                {action === "both" ? "Adding and updating" : action === "add" ? "Adding only" : "Updating only"}, finding products by {matchBy === "sku" ? "SKU" : "name and options"}. Stock numbers are {stockMode === "set" ? "the count on the shelf now" : "new stock to add"}.
              </p>
              <div className="flex gap-2">
                <Button type="button" variant="outline" onClick={() => setStep("map")} className="rounded-xl border-[#C7D1EE] bg-white text-xs font-semibold hover:bg-[#ECF1FF]">Back</Button>
                <Button type="button" disabled={willChange === 0} onClick={() => void runImport()} className="rounded-xl bg-brand text-xs font-semibold text-white hover:bg-brand-700">Import {willChange.toLocaleString()} rows</Button>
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
          <p className="flex items-center gap-2 text-base font-extrabold text-foreground"><CheckCircle2 className="size-5 text-emerald-600" /> Import finished</p>
          <ul className="grid gap-1 text-sm text-neutral-700 sm:grid-cols-2">
            <li><strong>{result.productsCreated}</strong> new products</li>
            <li><strong>{result.versionsCreated}</strong> new versions added</li>
            <li><strong>{result.versionsUpdated}</strong> versions updated</li>
            <li><strong>{result.stockChanges}</strong> stock changes logged</li>
            <li><strong>{result.skipped}</strong> skipped</li>
            <li><strong>{result.invalid}</strong> had a problem</li>
          </ul>
          <div className="flex flex-wrap gap-2">
            <Button asChild className="rounded-xl bg-brand text-xs font-semibold text-white hover:bg-brand-700"><Link href="/dashboard/products">See the products</Link></Button>
            {result.problems.length > 0 && <Button type="button" variant="outline" onClick={downloadProblems} className="rounded-xl border-[#C7D1EE] bg-white text-xs font-semibold hover:bg-[#ECF1FF]"><Download className="mr-1.5 size-3.5" /> Download the notes</Button>}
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
