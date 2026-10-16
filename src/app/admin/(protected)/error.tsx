"use client"

import { ErrorView } from "@/components/errors/error-view"

export default function AdminError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorView digest={error.digest} reset={reset} home="/admin" homeLabel="Back to overview" />
}
