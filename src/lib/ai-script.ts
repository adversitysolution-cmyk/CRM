import "server-only"
import { GoogleGenAI } from "@google/genai"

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
  /** What the business actually sells/does, set once in Settings and reused for every lead. */
  businessDescription: string | null
  recentNotes: string[]
}

let client: GoogleGenAI | null | undefined

function getClient(): GoogleGenAI | null {
  if (client !== undefined) return client
  const apiKey = process.env.GEMINI_API_KEY
  client = apiKey ? new GoogleGenAI({ apiKey }) : null
  return client
}

function businessContextBlock(lead: ScriptLeadContext): string {
  return lead.businessDescription
    ? `What ${lead.organizationName} actually sells/does: ${lead.businessDescription}`
    : `${lead.organizationName} hasn't described their business in Settings yet, so infer as little as possible — keep the script generic about the offer and focused on discovery questions instead.`
}

function leadContextBlock(lead: ScriptLeadContext): string {
  const extraFields = Object.entries(lead.data)
    .filter(([, v]) => typeof v === "string" || typeof v === "number")
    .slice(0, 10)
    .map(([k, v]) => `  - ${k}: ${v}`)
    .join("\n")

  return `Lead: ${lead.name ?? "Unknown name"}
Came in via: ${lead.sourceName} (${lead.sourceType.replace(/_/g, " ").toLowerCase()})
Current pipeline stage: ${lead.stage}
${extraFields ? `Form/lead fields submitted:\n${extraFields}` : "No extra form fields captured."}
${lead.recentNotes.length ? `Notes from previous calls (most recent first):\n${lead.recentNotes.map((n) => `  - ${n}`).join("\n")}` : "No previous call notes — this is the first outreach."}`
}

async function generateText(prompt: string, maxOutputTokens: number): Promise<string | null> {
  const ai = getClient()
  if (!ai) return null
  try {
    const response = await ai.models.generateContent({
      model: process.env.GEMINI_MODEL || "gemini-2.5-flash",
      contents: prompt,
      config: { maxOutputTokens },
    })
    return response.text?.trim() || null
  } catch (err) {
    console.error(
      JSON.stringify({ event: "ai_generation_failed", error: err instanceof Error ? err.message : "unknown" })
    )
    return null
  }
}

/**
 * Generates a short, structured call script for a telecaller to use on this
 * specific lead — grounded in what the business actually sells (from
 * Settings) and the lead's own stage and call history, not a generic
 * template. Falls back to a template when GEMINI_API_KEY isn't configured
 * or the call fails, so the feature never hard-fails.
 */
export async function generateCallScript(lead: ScriptLeadContext): Promise<string> {
  const prompt = `You are a senior sales coach preparing a telecaller for one specific phone call. Be concrete and specific to this lead and this business — never generic filler.

BUSINESS CONTEXT
${businessContextBlock(lead)}
Industry category: ${lead.companyType}

LEAD CONTEXT
${leadContextBlock(lead)}

Write a call script with these exact markdown sections:
## Opening
A natural, low-pressure opening line that references how the lead reached out and, if known, what they showed interest in. No generic "Hi, how are you today?" filler.

## Key talking points
3-5 bullets, each tied to what ${lead.organizationName} actually offers and what's known about this lead. If a previous call note mentions an objection or interest, address it directly here.

## Likely objections & responses
2-3 objections this specific lead is plausible to raise (based on their stage and notes), each with a short, honest response — not pushy sales-speak.

## Next step / close
One concrete next step appropriate to the lead's current stage (${lead.stage}). If they're new, the goal is discovery + booking a next step, not closing. If they're already in follow-up, reference the prior conversation.

Keep the whole script under 220 words — it's read in the seconds before dialing, not during the call. Do not invent facts about the lead or the business beyond what's given above.`

  const text = await generateText(prompt, 700)
  return text || fallbackScript(lead)
}

/**
 * Drafts a short WhatsApp message for this lead — casual, no subject line,
 * short enough to read on a phone. Falls back to a plain template.
 */
export async function generateWhatsAppMessage(lead: ScriptLeadContext): Promise<string> {
  const prompt = `You are drafting a WhatsApp message a telecaller will send to a sales lead on behalf of ${lead.organizationName}.

BUSINESS CONTEXT
${businessContextBlock(lead)}

LEAD CONTEXT
${leadContextBlock(lead)}

Write ONE WhatsApp message (not an email — no subject line, no formal letter structure). Rules:
- Under 60 words.
- Friendly, conversational, like a real person texting — not corporate.
- Reference how they reached out (${lead.sourceName}) if it reads naturally.
- End with a single clear, low-friction question or next step.
- Output ONLY the message text, nothing else (no quotes, no "Here's a draft:").`

  const text = await generateText(prompt, 300)
  return text || fallbackWhatsAppMessage(lead)
}

export type EmailDraft = { subject: string; body: string }

/**
 * Drafts a short sales follow-up email for this lead. Falls back to a plain
 * template when AI generation is unavailable.
 */
export async function generateEmailDraft(lead: ScriptLeadContext): Promise<EmailDraft> {
  const prompt = `You are drafting a follow-up sales email a telecaller will send to a lead on behalf of ${lead.organizationName}.

BUSINESS CONTEXT
${businessContextBlock(lead)}

LEAD CONTEXT
${leadContextBlock(lead)}

Write a short professional email. Respond in EXACTLY this format, nothing else:
SUBJECT: <subject line, under 8 words>
BODY:
<email body, under 150 words, plain text with line breaks, no HTML, ends with a clear call to action and signs off as "The ${lead.organizationName} team">`

  const text = await generateText(prompt, 400)
  if (!text) return fallbackEmailDraft(lead)

  const subjectMatch = text.match(/SUBJECT:\s*(.+)/i)
  const bodyMatch = text.match(/BODY:\s*([\s\S]+)/i)
  if (!subjectMatch || !bodyMatch) return fallbackEmailDraft(lead)

  return { subject: subjectMatch[1].trim(), body: bodyMatch[1].trim() }
}

export function fallbackScript(lead: ScriptLeadContext): string {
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

_This is a generic template — connect a GEMINI_API_KEY, and add your business description in Settings, to generate scripts tailored to each lead's details and call history._`
}

export function fallbackWhatsAppMessage(lead: ScriptLeadContext): string {
  const firstName = lead.name?.split(" ")[0] ?? "there"
  return `Hi ${firstName}! This is ${lead.organizationName} — saw you reached out via ${lead.sourceName}. Happy to help with whatever you were looking into. What's the best time for a quick call?`
}

export function fallbackEmailDraft(lead: ScriptLeadContext): EmailDraft {
  const firstName = lead.name?.split(" ")[0] ?? "there"
  return {
    subject: `Following up on your enquiry`,
    body: `Hi ${firstName},\n\nThanks for reaching out to ${lead.organizationName} via ${lead.sourceName}. I wanted to follow up and see how we can help.\n\nLet me know a good time to connect, or feel free to reply here with any questions.\n\nBest,\nThe ${lead.organizationName} team`,
  }
}
