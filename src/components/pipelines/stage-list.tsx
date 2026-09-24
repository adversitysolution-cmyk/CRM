"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import {
  ArrowUp,
  ArrowDown,
  Pencil,
  Check,
  X,
  Trash2,
  Loader2,
  DoorOpen,
  Trophy,
  XCircle,
  MessageCircle,
  Mail,
  Video,
  FileText,
  CreditCard,
  Webhook,
} from "lucide-react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  reorderStages,
  renameStage,
  setStageFlags,
  setStageFeatureFlags,
  setStageRoles,
  setStageDefaultAssignee,
  deleteStage,
} from "@/actions/pipelines"
import { UserCircle2 } from "lucide-react"
import { AutomationSettings } from "@/components/pipelines/automation-settings"
import { planAllows, PLAN_LABEL, minimumPlanFor } from "@/lib/plan"
import type { AutomationActionType, MemberRole, Plan } from "@prisma/client"

export type StageRow = {
  id: string
  name: string
  color: string
  position: number
  isEntryStage: boolean
  isWonStage: boolean
  isLostStage: boolean
  allowWhatsApp: boolean
  allowEmail: boolean
  allowMeeting: boolean
  allowQuotation: boolean
  allowPayment: boolean
  allowWebhook: boolean
  roles: MemberRole[]
  defaultAssignee: { id: string; name: string } | null
  automationRules: { id: string; actionType: AutomationActionType; config: { subject?: string; body?: string }; active: boolean }[]
  webhooks: { id: string; url: string; active: boolean }[]
  leadCount: number
}

export type AssignableMember = { id: string; name: string; title: string | null }

const ROLE_OPTIONS: { value: MemberRole; label: string }[] = [
  { value: "OWNER", label: "Owner" },
  { value: "ADMIN", label: "Admin" },
  { value: "MEMBER", label: "Member" },
  { value: "TELECALLER", label: "Telecaller" },
]

const FEATURE_OPTIONS: {
  key: keyof StageRow & string
  label: string
  icon: typeof MessageCircle
  feature: "WHATSAPP" | "EMAIL" | "MEETING" | "QUOTATION" | "PAYMENT" | "WEBHOOK"
}[] = [
  { key: "allowWhatsApp", label: "WhatsApp", icon: MessageCircle, feature: "WHATSAPP" },
  { key: "allowEmail", label: "Email", icon: Mail, feature: "EMAIL" },
  { key: "allowMeeting", label: "Meeting", icon: Video, feature: "MEETING" },
  { key: "allowQuotation", label: "Quotation", icon: FileText, feature: "QUOTATION" },
  { key: "allowPayment", label: "Payment", icon: CreditCard, feature: "PAYMENT" },
  { key: "allowWebhook", label: "Webhook", icon: Webhook, feature: "WEBHOOK" },
]

export function StageList({
  pipelineId,
  initialStages,
  plan,
  assignableMembers,
}: {
  pipelineId: string
  initialStages: StageRow[]
  plan: Plan
  assignableMembers: AssignableMember[]
}) {
  const [stages, setStages] = React.useState(initialStages)
  const [reordering, startReorder] = React.useTransition()
  const router = useRouter()

  React.useEffect(() => setStages(initialStages), [initialStages])

  function move(index: number, direction: -1 | 1) {
    const next = [...stages]
    const swapWith = index + direction
    if (swapWith < 0 || swapWith >= next.length) return
    ;[next[index], next[swapWith]] = [next[swapWith], next[index]]
    setStages(next)
    startReorder(async () => {
      const result = await reorderStages({ pipelineId, stageIds: next.map((s) => s.id) })
      if (result.ok) {
        router.refresh()
      } else {
        toast.error(result.message ?? "Couldn't reorder stages")
        setStages(stages)
      }
    })
  }

  return (
    <div className="space-y-3">
      {stages.map((stage, index) => (
        <StageRowItem
          key={stage.id}
          stage={stage}
          allStages={stages}
          plan={plan}
          assignableMembers={assignableMembers}
          isFirst={index === 0}
          isLast={index === stages.length - 1}
          disabled={reordering}
          onMoveUp={() => move(index, -1)}
          onMoveDown={() => move(index, 1)}
        />
      ))}
    </div>
  )
}

function StageRowItem({
  stage,
  allStages,
  plan,
  assignableMembers,
  isFirst,
  isLast,
  disabled,
  onMoveUp,
  onMoveDown,
}: {
  stage: StageRow
  allStages: StageRow[]
  plan: Plan
  assignableMembers: AssignableMember[]
  isFirst: boolean
  isLast: boolean
  disabled: boolean
  onMoveUp: () => void
  onMoveDown: () => void
}) {
  const router = useRouter()
  const [editingName, setEditingName] = React.useState(false)
  const [nameValue, setNameValue] = React.useState(stage.name)
  const [deleteOpen, setDeleteOpen] = React.useState(false)
  const [reassignTo, setReassignTo] = React.useState("")
  const [pending, startTransition] = React.useTransition()
  const [deletePending, startDeleteTransition] = React.useTransition()

  const otherStages = allStages.filter((s) => s.id !== stage.id)

  function saveName() {
    const trimmed = nameValue.trim()
    if (!trimmed || trimmed === stage.name) {
      setEditingName(false)
      setNameValue(stage.name)
      return
    }
    startTransition(async () => {
      const formData = new FormData()
      formData.set("stageId", stage.id)
      formData.set("name", trimmed)
      const result = await renameStage(undefined, formData)
      if (result.ok) {
        setEditingName(false)
        router.refresh()
      } else {
        toast.error(result.message ?? "Couldn't rename stage")
      }
    })
  }

  function toggleFlag(flag: "isEntryStage" | "isWonStage" | "isLostStage", value: boolean) {
    startTransition(async () => {
      const result = await setStageFlags(stage.id, { [flag]: value })
      if (result.ok) {
        router.refresh()
      } else {
        toast.error(result.message ?? "Couldn't update stage")
      }
    })
  }

  function toggleFeature(key: (typeof FEATURE_OPTIONS)[number]["key"], value: boolean) {
    startTransition(async () => {
      const result = await setStageFeatureFlags(stage.id, { [key]: value })
      if (result.ok) {
        router.refresh()
      } else {
        toast.error(result.message ?? "Couldn't update stage")
      }
    })
  }

  function toggleRole(role: MemberRole, checked: boolean) {
    const next = checked ? [...stage.roles, role] : stage.roles.filter((r) => r !== role)
    startTransition(async () => {
      const result = await setStageRoles(stage.id, next)
      if (result.ok) {
        router.refresh()
      } else {
        toast.error(result.message ?? "Couldn't update roles")
      }
    })
  }

  function setDefaultAssignee(userId: string) {
    startTransition(async () => {
      const result = await setStageDefaultAssignee(stage.id, userId === "none" ? null : userId)
      if (result.ok) {
        router.refresh()
      } else {
        toast.error(result.message ?? "Couldn't update the default owner")
      }
    })
  }

  function confirmDelete() {
    startDeleteTransition(async () => {
      const formData = new FormData()
      formData.set("stageId", stage.id)
      if (reassignTo) formData.set("reassignToStageId", reassignTo)
      const result = await deleteStage(undefined, formData)
      if (result.ok) {
        setDeleteOpen(false)
        router.refresh()
      } else {
        toast.error(result.message ?? "Couldn't delete stage")
      }
    })
  }

  return (
    <div className="rounded-2xl border border-[#E2DFD8] bg-white p-4 shadow-2xs">
      <div className="flex items-start gap-3">
        <div className="flex flex-col gap-0.5 pt-0.5">
          <Button
            size="icon"
            variant="ghost"
            disabled={isFirst || disabled}
            onClick={onMoveUp}
            className="size-6 rounded-md text-neutral-400 hover:text-neutral-900 disabled:opacity-30"
          >
            <ArrowUp className="size-3.5" />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            disabled={isLast || disabled}
            onClick={onMoveDown}
            className="size-6 rounded-md text-neutral-400 hover:text-neutral-900 disabled:opacity-30"
          >
            <ArrowDown className="size-3.5" />
          </Button>
        </div>

        <span className="mt-1.5 size-2.5 shrink-0 rounded-full" style={{ backgroundColor: stage.color }} />

        <div className="min-w-0 flex-1 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            {editingName ? (
              <div className="flex items-center gap-1.5">
                <Input
                  autoFocus
                  value={nameValue}
                  onChange={(e) => setNameValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") saveName()
                    if (e.key === "Escape") {
                      setEditingName(false)
                      setNameValue(stage.name)
                    }
                  }}
                  disabled={pending}
                  className="h-8 w-40 rounded-lg border-[#D8D5CD] bg-white text-sm text-neutral-900"
                />
                <Button size="icon" onClick={saveName} disabled={pending} className="size-7 rounded-md bg-neutral-900 hover:bg-neutral-800">
                  {pending ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
                </Button>
                <Button
                  size="icon"
                  variant="outline"
                  onClick={() => {
                    setEditingName(false)
                    setNameValue(stage.name)
                  }}
                  disabled={pending}
                  className="size-7 rounded-md border-[#D8D5CD]"
                >
                  <X className="size-3.5" />
                </Button>
              </div>
            ) : (
              <button onClick={() => setEditingName(true)} className="group flex items-center gap-1.5">
                <span className="text-sm font-bold text-neutral-900">{stage.name}</span>
                <Pencil className="size-3 text-neutral-300 opacity-0 transition-opacity group-hover:opacity-100" />
              </button>
            )}
            <span className="rounded-md border border-[#E2DFD8] bg-[#F4F1EB] px-1.5 py-0.5 text-[10px] font-semibold text-neutral-600">
              {stage.leadCount} lead{stage.leadCount === 1 ? "" : "s"}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <label className="flex items-center gap-1.5 text-[11px] font-medium text-neutral-700">
              <Switch
                size="sm"
                checked={stage.isEntryStage}
                disabled={pending}
                onCheckedChange={(v) => toggleFlag("isEntryStage", v)}
              />
              <DoorOpen className="size-3 text-neutral-400" />
              Entry stage
            </label>
            <label className="flex items-center gap-1.5 text-[11px] font-medium text-neutral-700">
              <Switch
                size="sm"
                checked={stage.isWonStage}
                disabled={pending}
                onCheckedChange={(v) => toggleFlag("isWonStage", v)}
              />
              <Trophy className="size-3 text-emerald-500" />
              Won
            </label>
            <label className="flex items-center gap-1.5 text-[11px] font-medium text-neutral-700">
              <Switch
                size="sm"
                checked={stage.isLostStage}
                disabled={pending}
                onCheckedChange={(v) => toggleFlag("isLostStage", v)}
              />
              <XCircle className="size-3 text-red-500" />
              Lost
            </label>
          </div>

          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold text-neutral-500">
              Actions available on a lead while it&apos;s in this stage
            </p>
            <div className="flex flex-wrap gap-x-4 gap-y-1.5">
              {FEATURE_OPTIONS.map((opt) => {
                const includedInPlan = planAllows(plan, opt.feature)
                const isOn = stage[opt.key] as boolean
                const locked = !includedInPlan && !isOn
                const onButUnusable = !includedInPlan && isOn
                return (
                  <label
                    key={opt.key}
                    title={
                      onButUnusable
                        ? `On, but inactive — needs the ${PLAN_LABEL[minimumPlanFor(opt.feature)]} plan or above (this org is on ${PLAN_LABEL[plan]})`
                        : locked
                          ? `Needs the ${PLAN_LABEL[minimumPlanFor(opt.feature)]} plan or above`
                          : undefined
                    }
                    className={`flex items-center gap-1.5 text-[11px] font-medium ${locked || onButUnusable ? "text-neutral-400" : "text-neutral-700"}`}
                  >
                    <Switch
                      size="sm"
                      checked={isOn}
                      disabled={pending || locked}
                      onCheckedChange={(v) => toggleFeature(opt.key, v)}
                    />
                    <opt.icon className="size-3 text-neutral-400" />
                    {opt.label}
                    {(locked || onButUnusable) && (
                      <span
                        className={`rounded border px-1 text-[9px] font-semibold ${
                          onButUnusable
                            ? "border-amber-200 bg-amber-50 text-amber-700"
                            : "border-[#E2DFD8] bg-[#F4F1EB] text-neutral-500"
                        }`}
                      >
                        {onButUnusable ? "inactive" : `${PLAN_LABEL[minimumPlanFor(opt.feature)]}+`}
                      </span>
                    )}
                  </label>
                )
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold text-neutral-500">
              Who can move a lead into this stage — leave all unchecked for no restriction
            </p>
            <div className="flex flex-wrap gap-x-4 gap-y-1.5">
              {ROLE_OPTIONS.map((opt) => (
                <label key={opt.value} className="flex items-center gap-1.5 text-[11px] text-neutral-700">
                  <Checkbox
                    checked={stage.roles.includes(opt.value)}
                    disabled={pending}
                    onCheckedChange={(v) => toggleRole(opt.value, v === true)}
                  />
                  {opt.label}
                </label>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold text-neutral-500">
              <UserCircle2 className="size-3" />
              Default owner — a lead is auto-handed to this one person the moment it enters this stage
            </p>
            <Select value={stage.defaultAssignee?.id ?? "none"} onValueChange={setDefaultAssignee} disabled={pending}>
              <SelectTrigger className="h-9 w-full max-w-72 rounded-lg border-[#D8D5CD] bg-white text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none" className="text-xs text-neutral-500">
                  No auto-handoff — stays with whoever&apos;s assigned
                </SelectItem>
                {assignableMembers.map((m) => (
                  <SelectItem key={m.id} value={m.id} className="text-xs text-neutral-800">
                    {m.name}
                    {m.title ? ` — ${m.title}` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <Button
          size="icon"
          variant="ghost"
          onClick={() => setDeleteOpen(true)}
          className="size-8 rounded-lg text-neutral-400 hover:bg-red-50 hover:text-red-600"
        >
          <Trash2 className="size-4" />
        </Button>
      </div>

      <AutomationSettings
        stageId={stage.id}
        allowEmail={stage.allowEmail}
        allowWhatsApp={stage.allowWhatsApp}
        allowWebhook={stage.allowWebhook}
        automationRules={stage.automationRules}
        webhooks={stage.webhooks}
      />

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent className="rounded-2xl border-[#E2DFD8] bg-white sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-neutral-900">Delete &quot;{stage.name}&quot;?</DialogTitle>
            <DialogDescription className="text-neutral-600">
              {stage.leadCount > 0
                ? `${stage.leadCount} lead(s) are in this stage. Pick where they move before deleting.`
                : "This stage has no leads on it and can be deleted safely."}
            </DialogDescription>
          </DialogHeader>

          {stage.leadCount > 0 && (
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-neutral-700">Move leads to</Label>
              <Select value={reassignTo} onValueChange={setReassignTo}>
                <SelectTrigger className="h-10 w-full rounded-xl border-[#D8D5CD] bg-white text-sm text-neutral-900">
                  <SelectValue placeholder="Choose a destination stage" />
                </SelectTrigger>
                <SelectContent className="rounded-xl border-[#E2DFD8] bg-white shadow-md">
                  {otherStages.map((s) => (
                    <SelectItem key={s.id} value={s.id} className="text-xs text-neutral-800 focus:bg-neutral-100">
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteOpen(false)}
              className="rounded-xl border-[#D8D5CD] bg-white text-neutral-700 hover:bg-[#F4F1EA] text-xs font-semibold"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={confirmDelete}
              disabled={deletePending || (stage.leadCount > 0 && !reassignTo)}
              className="rounded-xl bg-red-600 text-white hover:bg-red-700 text-xs font-semibold disabled:opacity-40"
            >
              {deletePending ? <Loader2 className="size-4 animate-spin" /> : "Delete stage"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
