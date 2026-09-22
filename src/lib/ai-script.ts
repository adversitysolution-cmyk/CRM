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
    ? `${lead.organizationName} (${lead.companyType}): ${lead.businessDescription}`
    : `Business description not added yet in Settings. Keep content discovery-focused and avoid making up services.`
}

function leadContextBlock(lead: ScriptLeadContext): string {
  const extraFields = Object.entries(lead.data)
    .filter(([, v]) => typeof v === "string" || typeof v === "number")
    .slice(0, 10)
    .map(([k, v]) => `  • ${k}: ${v}`)
    .join("\n")

  const isFollowUp = lead.recentNotes.length > 0
  const callHistory = isFollowUp
    ? `CALL HISTORY (most recent first):\n${lead.recentNotes.map((n) => `  ${n}`).join("\n")}`
    : `CALL HISTORY: None — this is the first time we are reaching out to this lead.`

  return `Name: ${lead.name ?? "Unknown"}
Email: ${lead.email ?? "Not provided"}
Phone: ${lead.phone ?? "Not provided"}
Source: ${lead.sourceName} (${lead.sourceType.replace(/_/g, " ").toLowerCase()})
Pipeline stage: ${lead.stage}
${extraFields ? `Lead form data:\n${extraFields}` : "No extra form data captured."}

${callHistory}`
}

function isFollowUpContext(lead: ScriptLeadContext): boolean {
  return lead.recentNotes.length > 0
}

async function generateText(prompt: string, maxOutputTokens: number): Promise<string | null> {
  const ai = getClient()
  if (!ai) return null
  try {
    const response = await ai.models.generateContent({
      model: process.env.GEMINI_MODEL || "gemini-3.6-flash",
      contents: prompt,
      config: { maxOutputTokens },
    })
    return response.text?.trim() || null
  } catch (err) {
    console.error(
      JSON.stringify({ event: "ai_generation_failed", error: err instanceof Error ? err.message : String(err) })
    )
    return null
  }
}

/**
 * Generates a telecaller call script grounded in business context, lead
 * details, and the full call history (with outcomes and notes).
 */
export async function generateCallScript(lead: ScriptLeadContext): Promise<string> {
  const followUp = isFollowUpContext(lead)
  const firstName = lead.name?.split(" ")[0] ?? "them"

  const prompt = `You are a senior sales coach writing a ready-to-use call script for a telecaller at ${lead.organizationName}. The telecaller reads this right before dialing — make it concrete, natural, and specific to this lead.

BUSINESS
${businessContextBlock(lead)}

LEAD
${leadContextBlock(lead)}

CONTEXT
${
  followUp
    ? `This is a FOLLOW-UP call. The telecaller must reference the last conversation directly. Do not treat this as a first call. Start from where things left off.`
    : `This is the FIRST outreach. The goal is to introduce, build trust, understand their need, and agree on a next step — not to close.`
}

Write the script in these exact markdown sections:

## Opening
${followUp ? `Write the EXACT words to say when ${firstName} picks up — a warm reconnection, not a cold open. Reference what was discussed last time by name (their concern, their interest, whatever they said) and why you're calling back now.` : `Write the EXACT words to say when ${firstName} picks up. Reference how they reached out (${lead.sourceName}) and give one natural sentence on what ${lead.organizationName} does. Warm, human, never salesy.`} 2-3 sentences. No filler like "How are you today?".

## Discovery questions
${followUp ? `3-4 questions that pick up exactly where the last call left off — confirming their situation hasn't changed, digging into the concern or objection they raised, or checking on the timeline they mentioned. Reference specifics from the call notes.` : `4-5 open questions to understand ${firstName}'s actual need, budget, timeline and decision process, grounded in whatever their lead form already tells you — don't re-ask what's already known, build on it.`} Write each as something the telecaller literally says out loud.

## Key talking points
${
  followUp
    ? `4-6 bullets. Start with a direct callback to the last call's notes/outcome, then address their specific interest or concern point by point, then bridge into why now is a good time to move forward. Each bullet is one clear sentence the telecaller can say.`
    : `4-6 bullets addressing what ${firstName} is likely looking for based on their lead data, how ${lead.organizationName} specifically solves that, and one proof point or differentiator. Each bullet is one clear sentence.`
}

## Likely objections & responses
3-4 objections this specific lead might plausibly raise right now (grounded in their stage: ${lead.stage}, their data, and call history — not generic sales objections). Each paired with a short, honest, non-pushy response the telecaller can say word-for-word.

## Next step / close
${lead.stage === "FOLLOW_UP" ? `They've been contacted before — push toward a firm decision or a scheduled meeting.` : lead.stage === "CONTACTED" ? `Move toward a demo, a detailed discussion, or a proposal.` : `Book a follow-up time, send something useful, or agree on a next contact date.`} Write 2-3 exact sentences the telecaller says to close the call, including how to confirm the next follow-up date out loud.

RULES
- Aim for 350-500 words total — this is a full working script the telecaller reads from, not a summary.
- Never invent facts not given above; if something isn't known, write a question to find it out instead of assuming it.
- Write words the telecaller can actually say out loud, not bullet notes or stage directions.
- If call history has specific details (a budget, a timeline, a named concern), reference them explicitly and by name, more than once if relevant.`

  const text = await generateText(prompt, 1400)
  return text || fallbackScript(lead)
}

/**
 * Drafts a WhatsApp message to send directly to the lead.
 * Reads their data and call history to make it specific, not templated.
 */
export async function generateWhatsAppMessage(lead: ScriptLeadContext): Promise<string> {
  const followUp = isFollowUpContext(lead)
  const firstName = lead.name?.split(" ")[0] ?? "there"

  const prompt = `You are writing a WhatsApp message that will be sent directly to a sales lead named ${firstName} from ${lead.organizationName}.

BUSINESS
${businessContextBlock(lead)}

LEAD
${leadContextBlock(lead)}

CONTEXT
${
  followUp
    ? `This is a follow-up message. The most recent call or interaction was: ${lead.recentNotes[0] ?? "not recorded"}. Reference it naturally.`
    : `This is the first message to this lead. They came in via ${lead.sourceName}.`
}

RULES
- Maximum 70 words.
- Write in first person as if you are the telecaller texting the lead personally.
- Start with "Hi ${firstName}" — do NOT start with the company name.
- Sound like a real person texting, not a marketing message.
- If there is specific data about their interest (from lead form or call notes), mention it specifically.
- End with ONE easy question or soft call to action — not multiple asks.
- Output ONLY the message text. No quotes, no "Here is the message:", no explanations.`

  const text = await generateText(prompt, 250)
  return text || fallbackWhatsAppMessage(lead)
}

export type EmailDraft = { subject: string; body: string }

/**
 * Drafts a professional email to send to the lead.
 * Subject and body are grounded in the lead's actual data and call history.
 */
export async function generateEmailDraft(lead: ScriptLeadContext): Promise<EmailDraft> {
  const followUp = isFollowUpContext(lead)
  const firstName = lead.name?.split(" ")[0] ?? "there"

  const prompt = `You are drafting an email that will be sent directly to a sales lead named ${firstName} from ${lead.organizationName}.

BUSINESS
${businessContextBlock(lead)}

LEAD
${leadContextBlock(lead)}

CONTEXT
${
  followUp
    ? `This is a follow-up email after a previous call. Last interaction: ${lead.recentNotes[0] ?? "not recorded"}. The email should pick up from that conversation.`
    : `This is the first email to this lead after they expressed interest via ${lead.sourceName}.`
}

Write a professional but warm email. Respond in EXACTLY this format — nothing else:
SUBJECT: <subject line — specific, under 9 words, no generic "Following up" allowed>
BODY:
<email body — 100–160 words, plain text, line breaks between paragraphs, no HTML. Open by referencing their specific interest or last call. Include one clear value statement from ${lead.organizationName}. End with a single, easy call to action. Sign off as "Warm regards,\n[Your name]\n${lead.organizationName}">

RULES
- Subject must be specific to THIS lead and THIS business — not a template subject.
- If their lead form has data (company name, budget, requirement), use it in the body.
- If there are call notes, reference the conversation.
- No marketing fluff. Sound like a real person who knows their situation.`

  const text = await generateText(prompt, 500)
  if (!text) return fallbackEmailDraft(lead)

  const subjectMatch = text.match(/SUBJECT:\s*(.+)/i)
  const bodyMatch = text.match(/BODY:\s*([\s\S]+)/i)
  if (!subjectMatch || !bodyMatch) return fallbackEmailDraft(lead)

  return { subject: subjectMatch[1].trim(), body: bodyMatch[1].trim() }
}

export function fallbackScript(lead: ScriptLeadContext): string {
  const firstName = lead.name?.split(" ")[0] ?? "there"
  const followUp = isFollowUpContext(lead)
  return `## Opening
${
  followUp
    ? `Hi ${firstName}, this is [your name] from ${lead.organizationName} again — following up on our last conversation. Is now still an okay time to talk?`
    : `Hi ${firstName}, this is [your name] calling from ${lead.organizationName}. You recently reached out to us via ${lead.sourceName} — do you have a couple of minutes to talk?`
}

## Discovery questions
- Confirm what they were originally interested in.
- Ask about their timeline and current situation.
- Ask what would need to be true for this to be a good fit for them.

## Key talking points
- Explain how ${lead.organizationName} can help, in one or two sentences.
- Share one concrete example or proof point.
- Address their stated interest directly.

## Likely objections & responses
- "Not the right time" → Ask if it's okay to follow up in a few days, and log a follow-up date.
- "Just browsing" → Offer to send more information by email/WhatsApp and stay in touch.
- "Need to think about it" → Ask what specifically they need to think through, and offer to help with that.

## Next step / close
Agree on a clear next step (demo, quote, follow-up call) before ending the call, and log the outcome and next follow-up date here.

_This is a generic template — connect a GEMINI_API_KEY, and add your business description in Settings, to generate a longer script tailored to each lead's details and call history._`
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
