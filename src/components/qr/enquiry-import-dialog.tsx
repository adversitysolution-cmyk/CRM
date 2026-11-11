"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Download, Loader2, Upload } from "lucide-react"
import { toast } from "sonner"
import { importEnquiries, type EnquiryImportResult } from "@/actions/enquiries"
import { downloadCsv, readSpreadsheet } from "@/lib/client-sheet"
import { guessEnquiryColumns, type EnquiryColumn, type EnquiryImportRecord } from "@/lib/enquiries"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"

const CHUNK = 200
const MAX_ROWS = 5000
const TEMPLATE = "Name,Email,Phone,Interested In,Product,Notes\r\nAsha Rao,asha@example.com,98765 43210,16 GB RAM and 512 GB storage,,Asked at the store\r\nRavi Kumar,ravi@example.com,,,Example Product,\r\n"
const LABEL: Record<EnquiryColumn, string> = { skip: "Not used", name: "Name", email: "Email", phone: "Phone", wants: "What they want", product: "Product", notes: "Notes" }

/** Adds people from a file to the Interested list. Columns are matched by their headings. */
export function EnquiryImportDialog() {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  const [fileName, setFileName] = React.useState("")
  const [headers, setHeaders] = React.useState<string[]>([])
  const [targets, setTargets] = React.useState<EnquiryColumn[]>([])
  const [rows, setRows] = React.useState<string[][]>([])
  const [consent, setConsent] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [busy, setBusy] = React.useState(false)
  const [result, setResult] = React.useState<EnquiryImportResult | null>(null)

  function reset() {
    setFileName(""); setHeaders([]); setTargets([]); setRows([]); setConsent(false); setError(null); setResult(null)
  }

  async function pick(file: File | undefined) {
    if (!file) return
    setError(null)
    try {
      const all = await readSpreadsheet(file)
      if (all.length < 2) throw new Error("The file needs a heading row and at least one person")
      if (all.length - 1 > MAX_ROWS) throw new Error(`Import up to ${MAX_ROWS} people at a time`)
      const [head, ...body] = all
      setFileName(file.name); setHeaders(head); setRows(body); setTargets(guessEnquiryColumns(head))
    } catch (e) {
      setError(e instanceof Error ? e.message : "The file could not be read")
    }
  }

  const records = React.useMemo(() => rows.map((row): EnquiryImportRecord => {
    const record: EnquiryImportRecord = { name: "", email: "", phone: "", wants: "", product: "", notes: "" }
    targets.forEach((target, column) => { if (target !== "skip") record[target] = (row[column] ?? "").trim() })
    return record
  }), [rows, targets])
  const ready = targets.includes("email") && (targets.includes("wants") || targets.includes("product"))

  async function run() {
    setBusy(true); setError(null)
    const total: EnquiryImportResult = { added: 0, skipped: 0, invalid: 0, problems: [] }
    for (let from = 0; from < records.length; from += CHUNK) {
      const response = await importEnquiries({ records: records.slice(from, from + CHUNK), consentEmail: consent })
      if (!response.ok || !response.data) {
        setError(`${response.ok ? "The import stopped" : (response.message ?? "The import stopped")}. ${total.added} people were added before it stopped.`)
        break
      }
      total.added += response.data.added; total.skipped += response.data.skipped; total.invalid += response.data.invalid
      response.data.problems.forEach((problem) => total.problems.push({ index: from + problem.index, reason: problem.reason }))
    }
    setBusy(false)
    setResult(total)
    router.refresh()
    if (total.added) toast.success(`${total.added} people added`)
  }

  function downloadProblems() {
    if (!result) return
    const q = (cell: string) => `"${cell.replace(/"/g, '""')}"`
    downloadCsv("interested-import-notes.csv", [["Row in file", "Note", ...headers].map(q).join(","), ...result.problems.sort((a, b) => a.index - b.index).map((problem) => [String(problem.index + 2), problem.reason, ...(rows[problem.index] ?? [])].map(q).join(","))].join("\r\n"))
  }

  return (
    <>
      <Button type="button" variant="outline" onClick={() => { reset(); setOpen(true) }} className="h-10 rounded-xl border-[#C7D1EE] bg-white px-4 text-xs font-semibold shadow-2xs hover:bg-[#E9EFFF]"><Upload className="mr-1.5 size-4" /> Import</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl border-[#DCE3F5] bg-white sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-foreground">Import people who want something</DialogTitle>
            <DialogDescription className="text-neutral-600">From an Excel or CSV file. They go on this list, not into your leads.</DialogDescription>
          </DialogHeader>
          {result ? (
            <div className="space-y-3 text-sm">
              <p className="font-bold text-foreground">{result.added} added, {result.skipped} already on the list, {result.invalid} had a problem.</p>
              {result.problems.length > 0 && <Button type="button" variant="outline" onClick={downloadProblems} className="rounded-xl border-[#C7D1EE] bg-white text-xs font-semibold"><Download className="mr-1.5 size-3.5" /> Download the notes</Button>}
              <DialogFooter><Button type="button" onClick={() => setOpen(false)} className="rounded-xl bg-brand text-xs font-semibold text-white hover:bg-brand-700">Done</Button></DialogFooter>
            </div>
          ) : (
            <div className="space-y-4">
              {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">{error}</p>}
              {!fileName ? (
                <div className="space-y-3">
                  <label className="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-[#C7D1EE] bg-[#F8FAFF] px-6 py-8 text-center hover:border-brand/50">
                    <Upload className="size-6 text-brand" />
                    <span className="text-sm font-bold">Choose a file</span>
                    <span className="text-xs text-neutral-500">Columns: Name, Email, Phone, Interested In, Product, Notes. Email and something they want are required.</span>
                    <input type="file" accept=".csv,.xlsx,.txt" className="sr-only" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = "" }} />
                  </label>
                  <Button type="button" variant="outline" onClick={() => downloadCsv("interested-template.csv", TEMPLATE)} className="h-9 rounded-xl border-[#C7D1EE] bg-white text-xs font-semibold"><Download className="mr-1.5 size-3.5" /> Download a sample file</Button>
                </div>
              ) : (
                <>
                  <p className="text-sm font-bold">{fileName} <span className="text-xs font-medium text-neutral-500">{rows.length} people</span></p>
                  <ul className="space-y-1 text-xs">
                    {headers.map((header, column) => <li key={column} className="flex justify-between gap-3 rounded-lg bg-[#F8FAFF] px-3 py-1.5"><span className="font-semibold">{header || `Column ${column + 1}`}</span><span className={targets[column] === "skip" ? "text-neutral-400" : "font-semibold text-brand"}>{LABEL[targets[column] ?? "skip"]}</span></li>)}
                  </ul>
                  {!ready && <p className="text-xs font-semibold text-amber-700">We could not find an Email column and a column saying what they want (Interested In or Product). Rename the headings and try again.</p>}
                  <label className="flex cursor-pointer items-start gap-2 text-xs text-neutral-700">
                    <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 accent-[#1212C8]" />
                    <span>These people agreed to be emailed about this. Leave it unticked and they are kept for your buying list only, and are never emailed.</span>
                  </label>
                  <DialogFooter>
                    <Button type="button" variant="outline" onClick={reset} className="rounded-xl border-[#C7D1EE] bg-white text-xs font-semibold">Choose another file</Button>
                    <Button type="button" disabled={!ready || busy} onClick={() => void run()} className="rounded-xl bg-brand text-xs font-semibold text-white hover:bg-brand-700">{busy ? <Loader2 className="size-4 animate-spin" /> : `Import ${rows.length} people`}</Button>
                  </DialogFooter>
                </>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
