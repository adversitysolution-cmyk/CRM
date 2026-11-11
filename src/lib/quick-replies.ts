import { z } from "zod"
import { firstNameOf } from "@/lib/whatsapp/templates"

/** Pure rules for saved replies, so the same wording logic runs in the picker, the settings page and tests. */

export const REPLY_VARIABLES = [
  { token: "{name}", description: "The customer's first name (or “there” if we do not know it)" },
  { token: "{company}", description: "Your company name" },
  { token: "{agent}", description: "The first name of the person sending it" },
] as const

export const quickReplySchema = z.object({
  title: z.string().trim().min(2, "Give it a short title, like “EMI options”").max(60, "Keep the title under 60 characters"),
  body: z.string().trim().min(1, "Write the message").max(1000, "Keep the message under 1000 characters"),
})
export type QuickReplyInput = z.infer<typeof quickReplySchema>

export function renderReply(body: string, values: { name: string | null; company: string; agent: string | null }): string {
  return body
    .replaceAll("{name}", firstNameOf(values.name) ?? "there")
    .replaceAll("{company}", values.company)
    .replaceAll("{agent}", firstNameOf(values.agent) ?? values.company)
}

/** Variables written in a message that we do not know, so the owner is warned before a telecaller sends "{nmae}" to a customer. */
export function unknownVariables(body: string): string[] {
  const known = new Set<string>(REPLY_VARIABLES.map((variable) => variable.token))
  return [...new Set(body.match(/\{[^{}\s]{1,30}\}/g) ?? [])].filter((token) => !known.has(token))
}
