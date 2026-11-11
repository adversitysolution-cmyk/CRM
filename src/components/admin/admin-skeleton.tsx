import { Skeleton } from "@/components/ui/skeleton"

export function AdminStatGridSkeleton({ rows = 2 }: { rows?: number }) {
  return (
    <div className="space-y-6">
      <Skeleton className="h-8 w-56 bg-[#E5EBFA]" />
      {Array.from({ length: rows }).map((_, row) => (
        <div key={row} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 bg-[#E5EBFA]" />
          ))}
        </div>
      ))}
      <Skeleton className="h-64 bg-[#E5EBFA]" />
    </div>
  )
}

export function AdminTableSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-8 w-48 bg-[#E5EBFA]" />
      <Skeleton className="h-10 w-full max-w-sm bg-[#E5EBFA]" />
      <Skeleton className="h-96 w-full bg-[#E5EBFA]" />
    </div>
  )
}
