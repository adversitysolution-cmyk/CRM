import { NotFoundView } from "@/components/errors/not-found-view"

export default function AdminNotFound() {
  return <NotFoundView home="/admin" homeLabel="Back to overview" />
}
