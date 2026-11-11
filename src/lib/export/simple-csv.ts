const FORMULA_PREFIX = /^[=+\-@\t\r]/

function cell(value: string | number | null | undefined) {
  let text = value === null || value === undefined ? "" : String(value)
  // A cell that starts like a formula would run when opened in Excel, so it is made plain text.
  if (FORMULA_PREFIX.test(text) && !/^\+\d+$/.test(text)) text = `'${text}`
  return `"${text.replace(/"/g, '""')}"`
}

/** Rows to a CSV Excel opens correctly (with the marker it needs for accents), safe against formula injection. */
export function buildSimpleCsv(headers: string[], rows: (string | number | null | undefined)[][]) {
  return "﻿" + [headers.map(cell).join(","), ...rows.map((row) => row.map(cell).join(","))].join("\r\n") + "\r\n"
}
