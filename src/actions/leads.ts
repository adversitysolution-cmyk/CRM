"use server"

import { revalidatePath } from "next/cache"
import { requireOrg } from "@/lib/auth"
import { deleteLeadForOrg } from "@/lib/queries/leads"
import type { ActionResult } from "@/actions/auth"

export async function deleteLead(id: string): Promise<ActionResult> {
    const { organization, membership } = await requireOrg()
    if (membership.role !== "OWNER" && membership.role !== "ADMIN") {
        return { ok: false, message: "Only owners and admins can delete leads" }
    }
    const result = await deleteLeadForOrg(organization.id, id)
    if (result.count === 0) return { ok: false, message: "Lead not found" }
    revalidatePath("/dashboard/leads")
    revalidatePath("/dashboard")
    return { ok: true }
}
