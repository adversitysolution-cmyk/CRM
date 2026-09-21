import type { Metadata } from "next"
import { requireOrg } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { ApiKeysTable } from "@/components/api-keys/api-keys-table"
import { CreateApiKeyDialog } from "@/components/api-keys/create-api-key-dialog"
import { CopyButton } from "@/components/copy-button"
import { env } from "@/lib/env"

export const metadata: Metadata = { title: "API keys" }

export default async function ApiKeysPage() {
  const { organization } = await requireOrg()
  const keys = await prisma.apiKey.findMany({
    where: { organizationId: organization.id },
    orderBy: { createdAt: "desc" },
  })

  const keyPrefix = keys.find((k) => !k.revokedAt)?.prefix ?? "lh_xxxxxxxx"
  const curlGet = `curl -H "Authorization: Bearer ${keyPrefix}..." \\
  "${env.APP_URL}/api/v1/leads?from=2026-09-01&to=2026-09-21&format=xlsx" -o leads.xlsx`
  const curlPost = `curl -X POST -H "Authorization: Bearer ${keyPrefix}..." -H "Content-Type: application/json" \\
  -d '{"name":"Ravi","email":"ravi@example.com","source":"Billing app"}' \\
  ${env.APP_URL}/api/v1/leads`

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">API keys</h1>
          <p className="text-muted-foreground text-sm">
            Let your own applications read and push leads.
          </p>
        </div>
        <CreateApiKeyDialog />
      </div>

      <Card>
        <CardContent className="pt-6">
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
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Using the API</CardTitle>
          <CardDescription>
            Send your key as <code>Authorization: Bearer &lt;key&gt;</code> or{" "}
            <code>X-API-Key: &lt;key&gt;</code>.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div>
            <p className="mb-1 text-sm font-medium">Export leads as Excel</p>
            <div className="bg-muted overflow-x-auto rounded-md p-3">
              <pre className="text-xs">{curlGet}</pre>
            </div>
            <CopyButton value={curlGet} className="mt-2" />
          </div>
          <div>
            <p className="mb-1 text-sm font-medium">Push a lead</p>
            <div className="bg-muted overflow-x-auto rounded-md p-3">
              <pre className="text-xs">{curlPost}</pre>
            </div>
            <CopyButton value={curlPost} className="mt-2" />
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
