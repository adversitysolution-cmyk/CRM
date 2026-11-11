export const BUDGET_RANGES = [
  "Under ₹1L",
  "₹1L–5L",
  "₹5L–10L",
  "₹10L–25L",
  "₹25L+",
] as const

export const TIMELINES = [
  "Immediate",
  "Within 1 month",
  "1–3 months",
  "3–6 months",
  "Not sure yet",
] as const

export type LeadQualificationFields = {
  serviceInterest: string | null
  budgetRange: string | null
  timeline: string | null
  decisionMaker: boolean | null
}

/** All four fields answered — decisionMaker included since `false` is a valid, meaningful answer, not "unset". */
export function isLeadQualified(lead: LeadQualificationFields): boolean {
  return (
    Boolean(lead.serviceInterest?.trim()) &&
    Boolean(lead.budgetRange?.trim()) &&
    Boolean(lead.timeline?.trim()) &&
    lead.decisionMaker !== null
  )
}
