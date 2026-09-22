"use client"

import { useFormStatus } from "react-dom"
import { LogOut, Loader2 } from "lucide-react"

/** Submit button for a `<form action={logOut}>` that shows a spinner the instant it's clicked. */
export function SignOutButton({ className, children }: { className?: string; children: React.ReactNode }) {
  const { pending } = useFormStatus()

  return (
    <button type="submit" disabled={pending} className={className}>
      {pending ? <Loader2 className="size-3.5 animate-spin" /> : <LogOut className="size-3.5" />}
      {pending ? "Signing out..." : children}
    </button>
  )
}
