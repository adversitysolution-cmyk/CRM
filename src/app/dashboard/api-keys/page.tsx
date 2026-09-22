import type { Metadata } from "next"
import { requireOrg, requireNonTelecaller } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { ApiKeysTable } from "@/components/api-keys/api-keys-table"
import { CreateApiKeyDialog } from "@/components/api-keys/create-api-key-dialog"
import { CopyButton } from "@/components/copy-button"
import { env } from "@/lib/env"
import { Terminal } from "lucide-react"

export const metadata: Metadata = { title: "API keys — LeadHub CRM" }

export default async function ApiKeysPage() {
  const { organization, membership } = await requireOrg()
  requireNonTelecaller(membership)
  const keys = await prisma.apiKey.findMany({
    where: { organizationId: organization.id },
    orderBy: { createdAt: "desc" },
  })

  const keyPrefix = keys.find((k) => !k.revokedAt)?.prefix ?? "lh_xxxxxxxx"
  const curlGet = `curl -H "Authorization: Bearer ${keyPrefix}..." \\
  "${env.APP_URL}/api/v1/leads?from=2026-09-01&to=2026-09-21&format=xlsx" -o leads.xlsx`
  const curlPost = `curl -X POST -H "Authorization: Bearer ${keyPrefix}..." -H "Content-Type: application/json" \\
  -d '{"name":"Sarah Connor","email":"sarah@example.com","phone":"+14155550192","source":"API"}' \\
  ${env.APP_URL}/api/v1/leads`

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-neutral-900">API Access & Keys</h1>
          <p className="text-xs sm:text-sm text-neutral-600 mt-1">
            Generate scoped tokens to query or stream leads programmatically.
          </p>
        </div>
        <CreateApiKeyDialog />
      </div>

      <div className="rounded-2xl border border-[#E2DFD8] bg-white p-6 shadow-2xs">
        <div className="mb-4">
          <h3 className="text-base font-bold text-neutral-900">Active API Keys</h3>
          <p className="text-xs text-neutral-500">Tokens are hashed with SHA-256 and never stored in plain text.</p>
        </div>
        <ApiKeysTable
          keys={keys.map((k) => ({
            id: k.id,
            name: k.name,
            prefix: k.prefix,
            createdAt: k.createdAt.toISOString(),
            lastUsedAt: k.lastUsedAt?.toISOString() ?? null,
            revoked: !!k.revokedAt,
          }))}
        />
      </div>

      <div className="rounded-2xl border border-[#E2DFD8] bg-white p-6 shadow-2xs space-y-5">
        <div>
          <div className="flex items-center gap-2 text-base font-bold text-neutral-900">
            <Terminal className="size-4 text-neutral-700" />
            <span>Developer Documentation & cURL Snippets</span>
          </div>
          <p className="text-xs text-neutral-500 mt-1">
            Send your key in the header as <code>Authorization: Bearer &lt;key&gt;</code> or <code>X-API-Key: &lt;key&gt;</code>.
          </p>
        </div>

        <div className="space-y-4">
          <div>
            <p className="mb-1.5 text-xs font-bold text-neutral-800 uppercase tracking-wide">Export leads as Excel via API</p>
            <div className="rounded-xl border border-[#ECE9E2] bg-[#FAF8F5] p-3 font-mono text-xs text-neutral-800 overflow-x-auto">
              <pre>{curlGet}</pre>
            </div>
            <CopyButton value={curlGet} className="mt-2 rounded-lg text-xs" />
          </div>

          <div>
            <p className="mb-1.5 text-xs font-bold text-neutral-800 uppercase tracking-wide">Push a lead via REST</p>
            <div className="rounded-xl border border-[#ECE9E2] bg-[#FAF8F5] p-3 font-mono text-xs text-neutral-800 overflow-x-auto">
              <pre>{curlPost}</pre>
            </div>
            <CopyButton value={curlPost} className="mt-2 rounded-lg text-xs" />
          </div>
        </div>
      </div>
    </div>
  )
}
