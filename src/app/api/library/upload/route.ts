import { createHash, randomBytes } from "node:crypto"
import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/db"
import { requireOrg } from "@/lib/auth"
import { getStorage } from "@/lib/storage"
import { MAX_LIBRARY_BYTES, safeFileName, sniffFileType } from "@/lib/library-rules"

export const dynamic = "force-dynamic"

const MAX_FILES_PER_COMPANY = 100
const json = (body: unknown, status = 200) => Response.json(body, { status })

/** Adds a price list or brochure to the library. A route and not a server action, because server actions are limited to 2 MB. */
export async function POST(request: Request) {
  const { organization, user, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") return json({ ok: false, message: "Only owners and admins can add files" }, 403)
  const declared = Number(request.headers.get("content-length") ?? 0)
  if (declared > MAX_LIBRARY_BYTES + 64 * 1024) return json({ ok: false, message: "That file is too large. The limit is 8 MB." }, 413)
  const form = await request.formData().catch(() => null)
  const file = form?.get("file")
  if (!(file instanceof File)) return json({ ok: false, message: "Choose a file" }, 400)
  if (file.size === 0) return json({ ok: false, message: "That file is empty" }, 400)
  if (file.size > MAX_LIBRARY_BYTES) return json({ ok: false, message: "That file is too large. The limit is 8 MB." }, 413)
  const bytes = Buffer.from(await file.arrayBuffer())
  const type = sniffFileType(bytes)
  if (!type) return json({ ok: false, message: "Only PDF, JPG and PNG files can be added." }, 415)
  if ((await prisma.libraryFile.count({ where: { organizationId: organization.id, archivedAt: null } })) >= MAX_FILES_PER_COMPANY) return json({ ok: false, message: `The library holds up to ${MAX_FILES_PER_COMPANY} files. Remove one you no longer use.` }, 409)
  const fileName = safeFileName(file.name, type.ext)
  const title = String(form?.get("title") ?? "").trim().slice(0, 80) || fileName.replace(/\.[a-z]+$/, "")
  const key = `${organization.id}/lib-${randomBytes(12).toString("hex")}.${type.ext}`
  await getStorage().put(key, bytes)
  try {
    await prisma.libraryFile.create({
      data: { organizationId: organization.id, title, description: String(form?.get("description") ?? "").trim().slice(0, 200), fileName, mimeType: type.mime, byteSize: bytes.length, key, sha256: createHash("sha256").update(bytes).digest("hex"), uploadedById: user.id },
    })
  } catch (error) {
    await getStorage().remove(key).catch(() => undefined)
    throw error
  }
  revalidatePath("/dashboard/whatsapp/library")
  return json({ ok: true })
}
