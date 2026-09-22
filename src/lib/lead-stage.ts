export const LEAD_STAGES = [
  "NEW",
  "ATTEMPTED",
  "CONTACTED",
  "FOLLOW_UP",
  "CONVERTED",
  "NOT_INTERESTED",
  "LOST",
] as const

export const CALL_OUTCOMES = [
  "CONNECTED",
  "NOT_ANSWERED",
  "BUSY",
  "SWITCHED_OFF",
  "WRONG_NUMBER",
  "CALLBACK_REQUESTED",
  "CONVERTED",
  "NOT_INTERESTED",
] as const

export const STAGE_LABEL: Record<string, string> = {
  NEW: "New",
  ATTEMPTED: "Attempted",
  CONTACTED: "Contacted",
  FOLLOW_UP: "Follow-up",
  CONVERTED: "Converted",
  NOT_INTERESTED: "Not interested",
  LOST: "Lost",
}

export const OUTCOME_LABEL: Record<string, string> = {
  CONNECTED: "Connected",
  NOT_ANSWERED: "Not answered",
  BUSY: "Busy",
  SWITCHED_OFF: "Switched off",
  WRONG_NUMBER: "Wrong number",
  CALLBACK_REQUESTED: "Callback requested",
  CONVERTED: "Converted",
  NOT_INTERESTED: "Not interested",
}

export const STAGE_STYLE: Record<string, string> = {
  NEW: "border-[#E2DFD8] bg-[#F4F1EB] text-neutral-700",
  ATTEMPTED: "border-amber-200 bg-amber-50 text-amber-800",
  CONTACTED: "border-blue-200 bg-blue-50 text-blue-800",
  FOLLOW_UP: "border-violet-200 bg-violet-50 text-violet-800",
  CONVERTED: "border-emerald-200 bg-emerald-50 text-emerald-800",
  NOT_INTERESTED: "border-neutral-300 bg-neutral-100 text-neutral-600",
  LOST: "border-red-200 bg-red-50 text-red-700",
}
