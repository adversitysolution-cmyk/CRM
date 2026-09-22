import { Skeleton } from "@/components/ui/skeleton"

export default function CallLeadLoading() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-10 w-72" />
      <div className="grid gap-6 lg:grid-cols-5">
        <div className="lg:col-span-3 space-y-6">
          <Skeleton className="h-72" />
          <Skeleton className="h-40" />
        </div>
        <div className="lg:col-span-2 space-y-6">
          <Skeleton className="h-48" />
          <Skeleton className="h-56" />
        </div>
      </div>
    </div>
  )
}
