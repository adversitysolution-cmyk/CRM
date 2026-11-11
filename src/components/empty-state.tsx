import type { LucideIcon } from "lucide-react"
import { cn } from "cn"

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon: LucideIcon
  title: string
  description?: string
  action?: React.ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-3.5 rounded-2xl border border-[#DCE3F5] bg-white py-14 px-6 text-center shadow-2xs",
        className
      )}
    >
      <div className="flex size-12 items-center justify-center rounded-2xl border border-[#E5EBFA] bg-[#F5F8FF] text-foreground shadow-2xs">
        <Icon className="size-5" />
      </div>
      <div className="space-y-1">
        <p className="font-bold text-sm sm:text-base text-foreground">{title}</p>
        {description && (
          <p className="text-neutral-600 max-w-sm text-xs sm:text-sm leading-relaxed">{description}</p>
        )}
      </div>
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}
