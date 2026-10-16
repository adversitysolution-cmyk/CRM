const STYLE: Record<string, string> = {
  DRAFT: "border-[#DCE3F5] bg-[#ECF1FF] text-neutral-700",
  ACTIVE: "border-emerald-200 bg-emerald-50 text-emerald-800",
  PAUSED: "border-amber-200 bg-amber-50 text-amber-800",
}
export function JourneyStatusBadge({ status }: { status: string }) {
  return <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${STYLE[status] ?? STYLE.DRAFT}`}>{status.charAt(0) + status.slice(1).toLowerCase()}</span>
}
