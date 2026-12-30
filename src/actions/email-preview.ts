"use server"

import { requireOrg } from "@/lib/auth"
import { designSchema } from "@/lib/campaign-design"
import { compileEmailDesign } from "@/lib/campaign-design-compile"
import { rateLimit } from "@/lib/rate-limit"

/**
 * Renders a design exactly as it will be sent: CSS inlined, unsafe markup removed.
 * Used for the live preview, so what you see is what recipients receive.
 */
export async function previewEmailDesign(input: unknown): Promise<{ ok: true; html: string; warnings: string[] } | { ok: false; message: string }> {
  const { user, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") return { ok: false, message: "Not allowed" }
  const limited = await rateLimit(`email-preview:${user.id}`, 90, 60_000)
  if (!limited.allowed) return { ok: false, message: "Previewing too fast. Wait a moment." }
  const parsed = designSchema.safeParse(input)
  if (!parsed.success) return { ok: false, message: "This design can’t be previewed yet" }
  const compiled = compileEmailDesign(parsed.data)
  if (!compiled.ok) return { ok: false, message: compiled.message }
  return { ok: true, html: compiled.html, warnings: compiled.warnings }
}
