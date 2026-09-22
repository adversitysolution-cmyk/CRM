import { Skeleton } from "@/components/ui/skeleton"

export default function CallsQueueLoading() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-9 w-56" />
      <Skeleton className="h-9 w-full max-w-md" />
      <Skeleton className="h-96" />
    </div>
  )
}
