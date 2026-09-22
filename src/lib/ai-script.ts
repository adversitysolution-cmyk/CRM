import "server-only"
import Anthropic from "@anthropic-ai/sdk"

export type ScriptLeadContext = {
  name: string | null
  email: string | null
  phone: string | null
  sourceName: string
  sourceType: string
  stage: string
  data: Record<string, unknown>
  organizationName: string
  companyType: string
  recentNotes: string[]
}

let client: Anthropic | null | undefined

function getClient(): Anthropic | null {
  if (client !== undefined) return client
  const apiKey = process.env.ANTHROPIC_API_KEY
  client = apiKey ? new Anthropic({ apiKey }) : null
  return client
}

/**
 * Generates a short, structured call script for a telecaller to use on this
 * specific lead. Falls back to a generic (but still useful) template when
 * ANTHROPIC_API_KEY isn't configured, so the feature never hard-fails.
 */
export async function generateCallScript(lead: ScriptLeadContext): Promise<string> {
  const anthropic = getClient()
  if (!anthropic) return fallbackScript(lead)

  const extraFields = Object.entries(lead.data)
    .filter(([, v]) => typeof v === "string" || typeof v === "number")
    .slice(0, 8)
    .map(([k, v]) => `- ${k}: ${v}`)
    .join("\n")

  const prompt = `You are helping a telecaller at "${lead.organizationName}" (a ${lead.companyType} business) prepare to call a sales lead. Write a short, natural-sounding call script tailored to this lead.

Lead details:
- Name: ${lead.name ?? "Unknown"}
- Came in via: ${lead.sourceName} (${lead.sourceType.replace(/_/g, " ").toLowerCase()})
- Current pipeline stage: ${lead.stage}
${extraFields ? `- Additional form fields:\n${extraFields}` : ""}
${lead.recentNotes.length ? `- Notes from previous calls:\n${lead.recentNotes.map((n) => `  - ${n}`).join("\n")}` : "- No previous call notes."}

Format the response in short markdown sections:
## Opening
## Key talking points
## Likely objections & responses
## Next step / close

Keep it concise and practical — this is read by the telecaller in the seconds before dialing. Do not invent facts about the lead beyond what's given.`

  try {
    const message = await anthropic.messages.create({
      model: process.env.ANTHROPIC_MODEL || "claude-sonnet-5",
      max_tokens: 700,
      messages: [{ role: "user", content: prompt }],
    })
    const text = message.content
      .filter((block) => block.type === "text")
      .map((block) => block.text)
      .join("\n")
      .trim()
    return text || fallbackScript(lead)
  } catch (err) {
    console.error(
      JSON.stringify({ event: "ai_script_generation_failed", error: err instanceof Error ? err.message : "unknown" })
    )
    return fallbackScript(lead)
  }
}

function fallbackScript(lead: ScriptLeadContext): string {
  const firstName = lead.name?.split(" ")[0] ?? "there"
  return `## Opening
Hi ${firstName}, this is [your name] calling from ${lead.organizationName}. You recently reached out to us via ${lead.sourceName} — do you have a couple of minutes to talk?

## Key talking points
- Confirm what they were originally interested in.
- Ask about their timeline and current situation.
- Explain how ${lead.organizationName} can help, in one or two sentences.

## Likely objections & responses
- "Not the right time" → Ask if it's okay to follow up in a few days, and log a follow-up date.
- "Just browsing" → Offer to send more information by email/WhatsApp and stay in touch.

## Next step / close
Agree on a clear next step (demo, quote, follow-up call) before ending the call, and log the outcome here.

_This is a generic template — connect an ANTHROPIC_API_KEY to generate scripts tailored to each lead's details and call history._`
}
