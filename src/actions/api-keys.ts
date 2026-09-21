"use server"

import { z } from "zod"
import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/db"
import { requireOrg } from "@/lib/auth"
import { generateApiKey } from "@/lib/api-keys"

export type CreateApiKeyResult =
  | { ok: true; fullKey: string }
  | { ok: false; message?: string; fieldErrors?: Record<string, string[]> }

const schema = z.object({
  name: z.string().trim().min(1, "Name is required").max(80),
})

export async function createApiKey(
  _prev: unknown,
  formData: FormData
): Promise<CreateApiKeyResult> {
  const { organization } = await requireOrg()
  const parsed = schema.safeParse({ name: formData.get("name") })
  if (!parsed.success) {
    return { ok: false, fieldErrors: parsed.error.flatten().fieldErrors }
  }

  const generated = generateApiKey()
  await prisma.apiKey.create({
    data: {
      organizationId: organization.id,
      name: parsed.data.name,
      prefix: generated.prefix,
      keyHash: generated.keyHash,
    },
  })

  revalidatePath("/dashboard/api-keys")
  return { ok: true, fullKey: generated.fullKey }
}

export async function revokeApiKey(id: string) {
  const { organization } = await requireOrg()
  await prisma.apiKey.updateMany({
    where: { id, organizationId: organization.id, revokedAt: null },
    data: { revokedAt: new Date() },
  })
  revalidatePath("/dashboard/api-keys")
}
