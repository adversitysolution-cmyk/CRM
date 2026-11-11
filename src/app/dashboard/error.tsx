"use client"

import { ErrorView } from "@/components/errors/error-view"

export default function DashboardError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorView digest={error.digest} reset={reset} home="/dashboard" homeLabel="Back to dashboard" />
}
