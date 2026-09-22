const STATUS_STYLE: Record<string, string> = {
  DRAFT: "border-[#E2DFD8] bg-[#F4F1EB] text-neutral-700",
  ACTIVE: "border-emerald-200 bg-emerald-50 text-emerald-800",
  COMPLETED: "border-blue-200 bg-blue-50 text-blue-800",
}

export function CampaignStatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-semibold ${STATUS_STYLE[status] ?? STATUS_STYLE.DRAFT}`}
    >
      {status}
    </span>
  )
}
