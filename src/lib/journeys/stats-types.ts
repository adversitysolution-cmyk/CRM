import { EXIT_REASON_TEXT } from "@/lib/journeys/whatsapp-rules"

export type NodeStats = {
  /** Leads currently sitting on this step (running or waiting). */
  here: number
  /** Leads that have finished this step. */
  done: number
  failed: number
  /** Email steps. */
  sent?: number
  opened?: number
  clicked?: number
  /** Wait-for-click steps. */
  branchClicked?: number
  branchTimeout?: number
  /** If / else steps. */
  branchYes?: number
  branchNo?: number
}

export type JourneyStatsSnapshot = {
  totals: Partial<Record<"ACTIVE" | "WAITING" | "ON_HOLD" | "COMPLETED" | "EXITED" | "FAILED", number>> & { all: number }
  exitReasons: Record<string, number>
  emails: { sent: number; failed: number; opened: number; clicked: number; unsubscribed: number }
  whatsapp: { sent: number; failed: number; delivered: number; read: number }
  followUps: number
  nodes: Record<string, NodeStats>
}

export const EXIT_REASON_LABEL: Record<string, string> = {
  ...EXIT_REASON_TEXT,
  lead_closed: "Lead reached a closed stage",
  call_logged: "A call was logged",
  meeting_booked: "Booked a meeting",
  unsubscribed: "Unsubscribed or not confirmed",
  no_email: "No email address",
  removed_manually: "Removed by a person",
}
