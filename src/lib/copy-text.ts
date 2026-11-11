/**
 * Copies text to the clipboard. The modern clipboard API only exists on secure pages
 * (https or localhost), so on plain http it falls back to a hidden text box.
 * Resolves true when the text was copied.
 */
export async function copyText(value: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value)
      return true
    }
  } catch {
    // fall through to the fallback below
  }
  try {
    const box = document.createElement("textarea")
    box.value = value
    box.setAttribute("readonly", "")
    box.style.cssText = "position:fixed;top:0;left:0;opacity:0;pointer-events:none"
    document.body.appendChild(box)
    box.select()
    const ok = document.execCommand("copy")
    document.body.removeChild(box)
    return ok
  } catch {
    return false
  }
}
