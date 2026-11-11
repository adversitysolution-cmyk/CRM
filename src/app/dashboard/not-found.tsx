import { NotFoundView } from "@/components/errors/not-found-view"

export default function DashboardNotFound() {
  return <NotFoundView home="/dashboard" homeLabel="Back to dashboard" />
}
