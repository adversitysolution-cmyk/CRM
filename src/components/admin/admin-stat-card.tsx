import type { LucideIcon } from "lucide-react"

export function AdminStatCard({
  label,
  value,
  icon: Icon,
  hint,
}: {
  label: string
  value: number | string
  icon?: LucideIcon
  hint?: string
}) {
  return (
    <div className="rounded-2xl border border-neutral-800 bg-neutral-900 p-5 shadow-2xs transition-all hover:border-neutral-700">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-neutral-400">{label}</span>
        {Icon && (
          <div className="flex size-8 items-center justify-center rounded-xl border border-neutral-800 bg-neutral-950 text-rose-400">
            <Icon className="size-4" />
          </div>
        )}
      </div>
      <div className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight text-white tabular-nums">
        {value}
      </div>
      {hint && <p className="mt-1 text-[11px] text-neutral-500">{hint}</p>}
    </div>
  )
}
