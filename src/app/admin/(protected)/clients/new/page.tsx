import type { Metadata } from "next"
import { NewClientForm } from "@/components/admin/new-client-form"

export const metadata: Metadata = { title: "New Client — LeadHub Admin" }

export default function AdminNewClientPage() {
  return (
    <div className="space-y-6 max-w-xl">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-neutral-900">Onboard a new client</h1>
        <p className="text-xs sm:text-sm text-neutral-600 mt-1">
          Creates the workspace and owner account, then emails a temporary password. The owner sets their own
          password on first login and builds their pipeline from there.
        </p>
      </div>

      <NewClientForm />
    </div>
  )
}
