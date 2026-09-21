"use client"

import * as React from "react"
import { toast } from "sonner"
import { Eye, EyeOff } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { CopyButton } from "@/components/copy-button"
import { googleFormsScript, microsoftFormsBody } from "@/lib/snippets"
import { sendTestLead } from "@/actions/sources"
import type { SourceType } from "@prisma/client"

export function SourceSetupTab({
  sourceId,
  type,
  webhookUrl,
  googleAdsKey,
  appUrl,
}: {
  sourceId: string
  type: SourceType
  webhookUrl: string
  googleAdsKey: string | null
  appUrl: string
}) {
  const [revealed, setRevealed] = React.useState(false)
  const [sendingTest, setSendingTest] = React.useState(false)

  async function handleSendTestLead() {
    setSendingTest(true)
    const result = await sendTestLead(sourceId)
    setSendingTest(false)
    if (result.ok) {
      toast.success("Test lead sent — check the Leads page or Recent leads tab")
    } else {
      toast.error(result.message ?? "Could not send test lead")
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Webhook URL</CardTitle>
          <CardDescription>
            This URL is the credential for this source. Keep it private; rotate it by deleting
            and recreating the source.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex gap-2">
          <Input readOnly value={webhookUrl} className="font-mono text-xs" />
          <CopyButton value={webhookUrl} />
        </CardContent>
      </Card>

      {type === "GOOGLE_FORMS" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Connect a Google Form</CardTitle>
            <CardDescription>
              1. Open your form → Extensions → Apps Script. 2. Paste the script below and save.
              3. Open Triggers (clock icon) → Add Trigger. 4. Choose <code>onFormSubmit</code>,
              event source &quot;From form&quot;, event type &quot;On form submit&quot;. 5. Save and
              authorize.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            <div className="bg-muted overflow-x-auto rounded-md p-3">
              <pre className="text-xs">{googleFormsScript(webhookUrl)}</pre>
            </div>
            <CopyButton value={googleFormsScript(webhookUrl)} label="Copy script" />
          </CardContent>
        </Card>
      )}

      {type === "MICROSOFT_FORMS" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Connect via Power Automate</CardTitle>
            <CardDescription>
              Create a flow: trigger &quot;When a new response is submitted&quot;, action &quot;Get
              response details&quot;, then an &quot;HTTP&quot; action (POST) to the URL above, with
              header <code>Content-Type: application/json</code> and a body built from the dynamic
              content list, following the pattern below. Note: the HTTP action needs a Power
              Automate plan with premium connectors — check current licensing before promising
              this to customers.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            <div className="bg-muted overflow-x-auto rounded-md p-3">
              <pre className="text-xs">{microsoftFormsBody(webhookUrl)}</pre>
            </div>
            <CopyButton value={microsoftFormsBody(webhookUrl)} label="Copy pattern" />
          </CardContent>
        </Card>
      )}

      {type === "GOOGLE_ADS" && googleAdsKey && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Google Ads webhook integration</CardTitle>
            <CardDescription>
              In your lead form asset, open &quot;Webhook integration&quot; and paste the URL above
              and the key below.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            <Label>Key</Label>
            <div className="flex gap-2">
              <Input
                readOnly
                type={revealed ? "text" : "password"}
                value={googleAdsKey}
                className="font-mono text-xs"
              />
              <Button type="button" variant="outline" size="icon" onClick={() => setRevealed((r) => !r)}>
                {revealed ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </Button>
              <CopyButton value={googleAdsKey} />
            </div>
          </CardContent>
        </Card>
      )}

      {type === "META_LEAD_ADS" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Meta Lead Ads</CardTitle>
            <CardDescription>
              This Page is subscribed to lead events. New leads arrive automatically at{" "}
              <code className="text-xs">{appUrl}/api/hooks/meta</code>. Use Meta&apos;s Lead Ads
              Testing Tool to send a live test lead.
            </CardDescription>
          </CardHeader>
        </Card>
      )}

      {type === "WEBHOOK" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Website or any app</CardTitle>
            <CardDescription>
              POST JSON, form-encoded, or multipart form data to the webhook URL above. A GET
              request returns <code>{"{\"status\":\"ready\"}"}</code> so you can check it in a
              browser.
            </CardDescription>
          </CardHeader>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Send a test lead</CardTitle>
          <CardDescription>
            Confirms the connection without waiting for a real submission.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button onClick={handleSendTestLead} disabled={sendingTest} variant="outline">
            {sendingTest ? "Sending…" : "Send test lead"}
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
