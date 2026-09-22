import { Skeleton } from "@/components/ui/skeleton"

export default function TelecallersLoading() {
  return (
    <div className="max-w-5xl space-y-6">
      <Skeleton className="h-9 w-56" />
      <Skeleton className="h-72" />
    </div>
  )
}
