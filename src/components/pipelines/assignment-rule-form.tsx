"use client"
import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { saveAssignmentRule } from "@/actions/assignment-rules"
import { Button } from "@/components/ui/button"
import type { AssignmentType, MemberRole } from "@prisma/client"

type Rule = { type: AssignmentType; targetUserId: string | null; targetRole: MemberRole | null } | null
export type AssignmentMember = { id: string; name: string; role: MemberRole }
export function AssignmentRuleForm({ stageId, rule, members }: { stageId: string; rule: Rule; members: AssignmentMember[] }) {
  const [type, setType] = useState<AssignmentType | "NONE">(rule?.type ?? "NONE")
  const [userId, setUserId] = useState(rule?.targetUserId ?? "")
  const [role, setRole] = useState<MemberRole>(rule?.targetRole ?? "TELECALLER")
  const [pending, startTransition] = useTransition()
  const router = useRouter()
  const selectClass = "h-9 rounded-lg border border-[#D8D5CD] bg-white px-2 text-xs text-neutral-800"
  return <form className="space-y-2 border-t border-[#ECE9E2] pt-3" onSubmit={e => {
    e.preventDefault()
    startTransition(async () => {
      try {
        const result = await saveAssignmentRule({ stageId, type, targetUserId: userId, targetRole: role })
        if (!result.ok) { toast.error(result.message ?? "Couldn't save assignment rule"); return }
        toast.success(type === "NONE" ? "Assignment rule removed" : "Assignment rule saved")
        router.refresh()
      } catch { toast.error("Couldn't save assignment rule. Please try again.") }
    })
  }}>
    <p className="text-xs font-semibold text-neutral-700">Assignment on stage entry</p>
    <div className="flex flex-wrap items-end gap-2">
      <label className="grid gap-1 text-xs text-neutral-600">Assignment method
        <select aria-label="Assignment method" className={selectClass} value={type} disabled={pending} onChange={e => setType(e.target.value as typeof type)}>
          <option value="NONE">Keep current owner</option><option value="SPECIFIC_USER">Specific user</option>
          <option value="ROLE_ROUND_ROBIN">Round-robin</option><option value="LEAST_LOADED">Least-loaded</option>
        </select>
      </label>
      {type === "SPECIFIC_USER" && <label className="grid gap-1 text-xs text-neutral-600">Assign to
        <select aria-label="Assign to" required className={selectClass} value={userId} disabled={pending} onChange={e => setUserId(e.target.value)}>
          <option value="">Choose active user</option>
          {userId && !members.some(m => m.id === userId) && <option value={userId} disabled>Previous user is unavailable</option>}
          {members.map(m => <option key={m.id} value={m.id}>{m.name} ({m.role.toLowerCase()})</option>)}
        </select>
      </label>}
      {(type === "ROLE_ROUND_ROBIN" || type === "LEAST_LOADED") && <label className="grid gap-1 text-xs text-neutral-600">Target role
        <select aria-label="Target role" className={selectClass} value={role} disabled={pending} onChange={e => setRole(e.target.value as MemberRole)}>
          {(["OWNER", "ADMIN", "MEMBER", "TELECALLER"] as const).map(r => <option key={r} value={r}>{r.toLowerCase()}</option>)}
        </select>
      </label>}
      <Button type="submit" size="sm" disabled={pending || (type === "SPECIFIC_USER" && !members.some(m => m.id === userId))}>{pending ? "Saving…" : "Save assignment"}</Button>
    </div>
    <p className="text-[11px] text-neutral-500">Applies on the next stage entry. Only active workspace users qualify. If none qualify, the current owner stays unchanged.</p>
    {type === "LEAST_LOADED" && <p className="text-[11px] text-neutral-500">Counts open leads across this workspace, excluding won/lost stages and the lead being moved.</p>}
  </form>
}
