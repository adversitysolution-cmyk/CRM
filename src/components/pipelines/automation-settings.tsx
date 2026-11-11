"use client"

import * as React from "react"
import { copyText } from "@/lib/copy-text"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Mail, MessageCircle, Webhook as WebhookIcon, Trash2, Copy, Check, Loader2, Plus } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog"
import { saveAutomationRule, createWebhook, setWebhookActive, deleteWebhook } from "@/actions/automation"
import type { AutomationActionType } from "@prisma/client"

type AutomationRuleRow = {
  id: string
  actionType: AutomationActionType
  config: { subject?: string; body?: string }
  active: boolean
}
type WebhookRow = { id: string; url: string; active: boolean }

export function AutomationSettings({
  stageId,
  allowEmail,
  allowWhatsApp,
  allowWebhook,
  isWonStage,
  automationRules,
  webhooks,
}: {
  stageId: string
  allowEmail: boolean
  allowWhatsApp: boolean
  allowWebhook: boolean
  isWonStage: boolean
  automationRules: AutomationRuleRow[]
  webhooks: WebhookRow[]
}) {
  if (!allowEmail && !allowWhatsApp && !allowWebhook) return null

  const emailRule = automationRules.find((r) => r.actionType === "SEND_EMAIL") ?? null
  const whatsappRule = automationRules.find((r) => r.actionType === "SEND_WHATSAPP") ?? null

  return (
    <div className="space-y-3 border-t border-[#E5EBFA] pt-3">
      <p className="text-xs font-semibold text-neutral-700">Automation on stage entry</p>
      {allowEmail && <RuleRow stageId={stageId} actionType="SEND_EMAIL" rule={emailRule} />}
      {allowWhatsApp && <RuleRow stageId={stageId} actionType="SEND_WHATSAPP" rule={whatsappRule} />}
      {allowWebhook && <WebhookSection stageId={stageId} webhooks={webhooks} isWonStage={isWonStage} />}
    </div>
  )
}

function RuleRow({
  stageId,
  actionType,
  rule,
}: {
  stageId: string
  actionType: "SEND_EMAIL" | "SEND_WHATSAPP"
  rule: AutomationRuleRow | null
}) {
  const isEmail = actionType === "SEND_EMAIL"
  const [subject, setSubject] = React.useState(rule?.config.subject ?? "")
  const [body, setBody] = React.useState(rule?.config.body ?? "")
  const [active, setActive] = React.useState(rule?.active ?? false)
  const [pending, startTransition] = React.useTransition()
  const router = useRouter()

  function save() {
    startTransition(async () => {
      const result = await saveAutomationRule({ stageId, actionType, subject: isEmail ? subject : undefined, body, active })
      if (result.ok) {
        toast.success(active ? `${isEmail ? "Email" : "WhatsApp"} automation saved` : "Automation turned off")
        router.refresh()
      } else {
        toast.error(result.message ?? "Couldn't save automation")
      }
    })
  }

  return (
    <div className="space-y-1.5 rounded-xl border border-[#E5EBFA] bg-[#F5F8FF] p-3">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-[11px] font-semibold text-neutral-700">
          {isEmail ? <Mail className="size-3.5 text-blue-600" /> : <MessageCircle className="size-3.5 text-emerald-600" />}
          Auto-send {isEmail ? "email" : "WhatsApp"} on entry
        </span>
        <Switch size="sm" checked={active} disabled={pending} onCheckedChange={setActive} />
      </div>
      {active && (
        <div className="space-y-1.5 pt-1">
          {isEmail && (
            <Input
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Subject"
              disabled={pending}
              className="h-8 rounded-lg border-[#C7D1EE] bg-white text-xs text-foreground"
            />
          )}
          <Textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Message body"
            disabled={pending}
            className="min-h-14 rounded-lg border-[#C7D1EE] bg-white text-xs text-foreground"
          />
          <Button
            size="sm"
            onClick={save}
            disabled={pending || !body.trim()}
            className="h-7 rounded-lg bg-brand text-white hover:bg-brand-700 text-[11px] font-semibold"
          >
            {pending ? <Loader2 className="size-3 animate-spin" /> : "Save"}
          </Button>
        </div>
      )}
    </div>
  )
}

function WebhookSection({
  stageId,
  webhooks,
  isWonStage,
}: {
  stageId: string
  webhooks: WebhookRow[]
  isWonStage: boolean
}) {
  const [addOpen, setAddOpen] = React.useState(false)
  const [url, setUrl] = React.useState("")
  const [pending, startTransition] = React.useTransition()
  const [newSecret, setNewSecret] = React.useState<string | null>(null)
  const [copied, setCopied] = React.useState(false)
  const router = useRouter()

  function submit() {
    startTransition(async () => {
      const formData = new FormData()
      formData.set("stageId", stageId)
      formData.set("url", url)
      const result = await createWebhook(undefined, formData)
      if (!result.ok) {
        toast.error(result.message ?? "Couldn't create webhook")
        return
      }
      if (result.data) {
        setNewSecret(result.data.secret)
        setUrl("")
        setAddOpen(false)
        router.refresh()
      }
    })
  }

  function toggle(id: string, value: boolean) {
    startTransition(async () => {
      const result = await setWebhookActive(id, value)
      if (result.ok) router.refresh()
      else toast.error(result.message ?? "Couldn't update webhook")
    })
  }

  function remove(id: string) {
    startTransition(async () => {
      const result = await deleteWebhook(id)
      if (result.ok) router.refresh()
      else toast.error(result.message ?? "Couldn't delete webhook")
    })
  }

  return (
    <div className="space-y-1.5 rounded-xl border border-[#E5EBFA] bg-[#F5F8FF] p-3">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-[11px] font-semibold text-neutral-700">
          <WebhookIcon className="size-3.5 text-violet-600" />
          Webhooks on entry
        </span>
        <Button
          size="sm"
          variant="outline"
          onClick={() => setAddOpen(true)}
          className="h-7 rounded-lg border-[#C7D1EE] bg-white text-[11px] font-semibold"
        >
          <Plus className="size-3 mr-1" />
          Add
        </Button>
      </div>

      {isWonStage && (
        <p className="text-[10px] leading-snug text-neutral-500">
          This is your won stage — webhooks here receive the full{" "}
          <span className="font-mono">lead.converted</span> payload (contact, value, latest quotation, assigned
          telecaller) instead of the generic stage-entry event.
        </p>
      )}

      {webhooks.length > 0 && (
        <div className="space-y-1.5 pt-1">
          {webhooks.map((w) => (
            <div key={w.id} className="flex items-center justify-between gap-2 rounded-lg border border-[#E5EBFA] bg-white px-2.5 py-1.5">
              <span className="min-w-0 truncate font-mono text-[10px] text-neutral-600">{w.url}</span>
              <div className="flex shrink-0 items-center gap-1.5">
                <Switch size="sm" checked={w.active} disabled={pending} onCheckedChange={(v) => toggle(w.id, v)} />
                <Button
                  size="icon"
                  variant="ghost"
                  disabled={pending}
                  onClick={() => remove(w.id)}
                  className="size-6 rounded-md text-neutral-400 hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 className="size-3" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="rounded-2xl border-[#DCE3F5] bg-white sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-foreground">Add webhook</DialogTitle>
            <DialogDescription className="text-neutral-600">
              We&apos;ll POST a signed JSON payload here every time a lead enters this stage.
            </DialogDescription>
          </DialogHeader>
          <Input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://example.com/webhooks/leadhub"
            disabled={pending}
            className="h-10 rounded-xl border-[#C7D1EE] bg-white text-sm text-foreground"
          />
          <Button
            onClick={submit}
            disabled={pending || !url.trim()}
            className="rounded-xl bg-brand text-white hover:bg-brand-700 text-xs font-semibold"
          >
            {pending ? <Loader2 className="size-4 animate-spin" /> : "Create webhook"}
          </Button>
        </DialogContent>
      </Dialog>

      <Dialog open={newSecret !== null} onOpenChange={(open) => !open && setNewSecret(null)}>
        <DialogContent className="rounded-2xl border-[#DCE3F5] bg-white sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-foreground">Webhook created</DialogTitle>
            <DialogDescription className="text-neutral-600">
              Copy this signing secret now — it won&apos;t be shown again. Verify the{" "}
              <code className="text-[11px]">X-LeadHub-Signature</code> header against it on your end.
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-center gap-2 rounded-xl border border-[#C7D1EE] bg-[#F5F8FF] px-3 py-2">
            <code className="min-w-0 flex-1 truncate text-xs text-foreground">{newSecret}</code>
            <Button
              size="icon"
              variant="ghost"
              onClick={async () => {
                if (newSecret && !(await copyText(newSecret))) return
                setCopied(true)
              }}
              className="size-7 shrink-0 rounded-lg text-neutral-500 hover:text-foreground"
            >
              {copied ? <Check className="size-3.5 text-emerald-600" /> : <Copy className="size-3.5" />}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
