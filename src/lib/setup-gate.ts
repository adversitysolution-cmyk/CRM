import "server-only"
import { getSetupStatus } from "@/lib/setup-status"
import { checkNeed, type Need, type SetupRedirect } from "@/lib/setup-rules"

type Org = Parameters<typeof getSetupStatus>[0]

export type GateRefusal = { ok: false; message: string; setup: SetupRedirect }

/**
 * The server-side half of "do the setup first". Returns a refusal naming the first thing that is missing, with the page that fixes it,
 * or null when everything the action needs is in place. Pages show it as a prompt; actions return it so nothing can be skipped by
 * going around the page.
 */
export async function gate(organization: Org, needs: Need[]): Promise<GateRefusal | null> {
  if (needs.length === 0) return null
  const { status, facts } = await getSetupStatus(organization)
  for (const need of needs) {
    const answer = checkNeed(status, facts, need)
    if (!answer.ready) return { ok: false, message: answer.message, setup: { need: answer.need, message: answer.message, href: answer.href, action: answer.action } }
  }
  return null
}

/** For a page that decides what to show or let people add: the answer for each need, ready or the redirect to offer. */
export async function gaps(organization: Org): Promise<Record<Need, SetupRedirect | null>> {
  const { status, facts } = await getSetupStatus(organization)
  const out = {} as Record<Need, SetupRedirect | null>
  for (const need of ["email", "whatsapp", "template", "pipeline"] as const) {
    const answer = checkNeed(status, facts, need)
    out[need] = answer.ready ? null : { need: answer.need, message: answer.message, href: answer.href, action: answer.action }
  }
  return out
}
