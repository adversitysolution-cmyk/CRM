"use client"

import { ErrorView } from "@/components/errors/error-view"

export default function RootError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorView fullPage digest={error.digest} reset={reset} />
}
