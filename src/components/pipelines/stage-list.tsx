"use client"

import Link from "next/link"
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
  ClipboardCheck,
  Timer,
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
  setStageHandler,
  setStageSla,
  deleteStage,
} from "@/actions/pipelines"
import { UserCircle2 } from "lucide-react"
import { AutomationSettings } from "@/components/pipelines/automation-settings"
import type { AutomationActionType, StageHandlerType } from "@prisma/client"

/** What the client's plan allows, as plain data so it can cross from the server page to this client component. */
export type PlanInfo = { name: string; features: string[]; minimumPlanByFeature: Record<string, string> }

export type StageRow = {
  id: string
  name: string
  color: string
  position: number
  isEntryStage: boolean
  isWonStage: boolean
  isLostStage: boolean
  requiresQualification: boolean
  slaHours: number | null
  allowWhatsApp: boolean
  allowEmail: boolean
  allowMeeting: boolean
  allowQuotation: boolean
  allowPayment: boolean
  allowWebhook: boolean
  handlerType: StageHandlerType
  handlerTeam: { id: string; name: string } | null
  automationRules: { id: string; actionType: AutomationActionType; config: { subject?: string; body?: string }; active: boolean }[]
  webhooks: { id: string; url: string; active: boolean }[]
  leadCount: number
}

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
  teams,
}: {
  pipelineId: string
  initialStages: StageRow[]
  plan: PlanInfo
  teams: { id: string; name: string; _count: { memberships: number } }[]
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
          teams={teams}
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
  teams,
  isFirst,
  isLast,
  disabled,
  onMoveUp,
  onMoveDown,
}: {
  stage: StageRow
  allStages: StageRow[]
  plan: PlanInfo
  teams: { id: string; name: string; _count: { memberships: number } }[]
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
  const [slaInput, setSlaInput] = React.useState(stage.slaHours === null ? "" : String(stage.slaHours))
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

  function toggleFlag(flag: "isEntryStage" | "isWonStage" | "isLostStage" | "requiresQualification", value: boolean) {
    startTransition(async () => {
      const result = await setStageFlags(stage.id, { [flag]: value })
      if (result.ok) {
        router.refresh()
      } else {
        toast.error(result.message ?? "Couldn't update stage")
      }
    })
  }

  function saveSla() {
    const trimmed = slaInput.trim()
    const hours = trimmed === "" ? null : Number(trimmed)
    if (hours === stage.slaHours) return
    if (hours !== null && (!Number.isInteger(hours) || hours < 1)) {
      toast.error("SLA must be a whole number of hours, or blank to clear it")
      setSlaInput(stage.slaHours === null ? "" : String(stage.slaHours))
      return
    }
    startTransition(async () => {
      const result = await setStageSla(stage.id, hours)
      if (result.ok) router.refresh()
      else {
        toast.error(result.message ?? "Couldn't update SLA")
        setSlaInput(stage.slaHours === null ? "" : String(stage.slaHours))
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

  function updateHandler(value: string) {
    startTransition(async () => {
      const result = value.startsWith("team:")
        ? await setStageHandler(stage.id, { type: "TEAM", teamId: value.slice(5) })
        : await setStageHandler(stage.id, { type: value as "KEEP_CURRENT" | "TELECALLER" })
      if (result.ok) {
        router.refresh()
      } else {
        toast.error(result.message ?? "Couldn't update the stage handler")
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
    <div className="rounded-2xl border border-[#DCE3F5] bg-white p-4 shadow-2xs">
      <div className="flex items-start gap-3">
        <div className="flex flex-col gap-0.5 pt-0.5">
          <Button
            size="icon"
            variant="ghost"
            disabled={isFirst || disabled}
            onClick={onMoveUp}
            className="size-6 rounded-md text-neutral-400 hover:text-foreground disabled:opacity-30"
          >
            <ArrowUp className="size-3.5" />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            disabled={isLast || disabled}
            onClick={onMoveDown}
            className="size-6 rounded-md text-neutral-400 hover:text-foreground disabled:opacity-30"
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
                  className="h-8 w-40 rounded-lg border-[#C7D1EE] bg-white text-sm text-foreground"
                />
                <Button size="icon" onClick={saveName} disabled={pending} className="size-7 rounded-md bg-brand hover:bg-brand-700">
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
                  className="size-7 rounded-md border-[#C7D1EE]"
                >
                  <X className="size-3.5" />
                </Button>
              </div>
            ) : (
              <button onClick={() => setEditingName(true)} className="group flex items-center gap-1.5">
                <span className="text-sm font-bold text-foreground">{stage.name}</span>
                <Pencil className="size-3 text-neutral-300 opacity-0 transition-opacity group-hover:opacity-100" />
              </button>
            )}
            <span className="rounded-md border border-[#DCE3F5] bg-[#ECF1FF] px-1.5 py-0.5 text-[10px] font-semibold text-neutral-600">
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
            <label
              className="flex items-center gap-1.5 text-[11px] font-medium text-neutral-700"
              title="A lead can't move into this stage until service interest, budget, timeline, and decision-maker are all filled in"
            >
              <Switch
                size="sm"
                checked={stage.requiresQualification}
                disabled={pending}
                onCheckedChange={(v) => toggleFlag("requiresQualification", v)}
              />
              <ClipboardCheck className="size-3 text-violet-500" />
              Requires qualification
            </label>
            <label
              className="flex items-center gap-1.5 text-[11px] font-medium text-neutral-700"
              title="Flags this lead and notifies the assigned worker + owners/admins if it sits here past this many hours without contact"
            >
              <Timer className="size-3 text-amber-500" />
              SLA (hours)
              <Input
                type="number"
                min={1}
                value={slaInput}
                onChange={(e) => setSlaInput(e.target.value)}
                onBlur={saveSla}
                disabled={pending}
                placeholder="None"
                className="h-7 w-16 rounded-md border-[#C7D1EE] bg-white px-2 text-[11px]"
              />
            </label>
          </div>

          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold text-neutral-500">
              Actions available on a lead while it&apos;s in this stage
            </p>
            <div className="flex flex-wrap gap-x-4 gap-y-1.5">
              {FEATURE_OPTIONS.map((opt) => {
                const includedInPlan = plan.features.includes(opt.feature)
                const neededPlan = plan.minimumPlanByFeature[opt.feature]
                const isOn = stage[opt.key] as boolean
                const locked = !includedInPlan && !isOn
                const onButUnusable = !includedInPlan && isOn
                return (
                  <label
                    key={opt.key}
                    title={
                      onButUnusable
                        ? `On, but inactive — needs ${neededPlan ? `the ${neededPlan} plan or above` : "a higher plan"} (this company is on ${plan.name})`
                        : locked
                          ? `Needs ${neededPlan ? `the ${neededPlan} plan or above` : "a higher plan"}`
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
                            : "border-[#DCE3F5] bg-[#ECF1FF] text-neutral-500"
                        }`}
                      >
                        {onButUnusable ? "inactive" : neededPlan ? `${neededPlan}+` : "Upgrade"}
                      </span>
                    )}
                  </label>
                )
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold text-neutral-500">
              <UserCircle2 className="size-3" />
              Stage handled by
            </p>
            <Select
              value={stage.handlerType === "TEAM" && stage.handlerTeam ? `team:${stage.handlerTeam.id}` : stage.handlerType}
              onValueChange={updateHandler}
              disabled={pending}
            >
              <SelectTrigger className="h-9 w-full max-w-72 rounded-lg border-[#C7D1EE] bg-white text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="KEEP_CURRENT" className="text-xs text-neutral-500">
                  Keep current owner
                </SelectItem>
                <SelectItem value="TELECALLER" className="text-xs text-neutral-800">
                  Telecaller (assigned manually)
                </SelectItem>
                {teams.map((team) => (
                  <SelectItem key={team.id} value={`team:${team.id}`} className="text-xs text-neutral-800">
                    {team.name} · {team._count.memberships} member{team._count.memberships === 1 ? "" : "s"}
                  </SelectItem>
                ))}
                {teams.length === 0 && (
                  <SelectItem value="no-team" disabled className="text-xs text-neutral-400">
                    Business team (none created yet)
                  </SelectItem>
                )}
              </SelectContent>
            </Select>
            <p className="text-[10px] text-neutral-500">
              {teams.length === 0 ? (
                <>
                  To hand leads to business developers, first{" "}
                  <Link href="/dashboard/settings/telecallers" className="font-semibold text-brand underline underline-offset-2">create a business team and add them in My team</Link>
                  . The team then appears in this list.
                </>
              ) : (
                "Team stages automatically hand the lead to the active member with the lightest open workload."
              )}
            </p>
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
        isWonStage={stage.isWonStage}
        automationRules={stage.automationRules}
        webhooks={stage.webhooks}
      />

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent className="rounded-2xl border-[#DCE3F5] bg-white sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-foreground">Delete &quot;{stage.name}&quot;?</DialogTitle>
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
                <SelectTrigger className="h-10 w-full rounded-xl border-[#C7D1EE] bg-white text-sm text-foreground">
                  <SelectValue placeholder="Choose a destination stage" />
                </SelectTrigger>
                <SelectContent className="rounded-xl border-[#DCE3F5] bg-white shadow-md">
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
              className="rounded-xl border-[#C7D1EE] bg-white text-neutral-700 hover:bg-[#ECF1FF] text-xs font-semibold"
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
