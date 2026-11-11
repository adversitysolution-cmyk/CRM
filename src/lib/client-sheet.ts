import Papa from "papaparse"
import { cellToString } from "@/lib/lead-import"

/** Reads an Excel (.xlsx) or CSV file in the browser into rows of text. The first row is the headings. Nothing is uploaded. */
export async function readSpreadsheet(file: File): Promise<string[][]> {
  const lower = file.name.toLowerCase()
  if (lower.endsWith(".xls")) throw new Error("Old .xls files are not supported. Save it as .xlsx or .csv and try again")
  let raw: unknown[][]
  if (lower.endsWith(".xlsx")) {
    const { readSheet } = await import("read-excel-file/browser")
    raw = (await readSheet(file)) as unknown[][]
  } else if (lower.endsWith(".csv") || lower.endsWith(".txt")) {
    const parsed = await new Promise<Papa.ParseResult<string[]>>((resolve, reject) =>
      Papa.parse<string[]>(file, { skipEmptyLines: "greedy", complete: resolve, error: reject }),
    )
    raw = parsed.data
  } else throw new Error("Choose an Excel (.xlsx) or CSV (.csv) file")
  const rows = raw.map((row) => row.map(cellToString))
  // Trim columns that are empty all the way down.
  const width = Math.max(0, ...rows.map((row) => row.length))
  const used = Array.from({ length: width }, (_, column) => rows.some((row) => (row[column] ?? "") !== ""))
  return rows.map((row) => Array.from({ length: width }, (_, column) => row[column] ?? "").filter((_, column) => used[column]))
}

/** Saves text as a file the person can open in Excel (with the marker Excel needs to read accents correctly). */
export function downloadCsv(name: string, text: string) {
  const url = URL.createObjectURL(new Blob(["﻿" + text], { type: "text/csv;charset=utf-8" }))
  const link = document.createElement("a")
  link.href = url
  link.download = name
  link.click()
  URL.revokeObjectURL(url)
}
