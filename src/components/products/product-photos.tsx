"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { ImagePlus, Loader2, Star, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { addProductImage, makePrimaryProductImage, removeProductImage } from "@/actions/products"
import { shrinkImage } from "@/lib/client-image"
import { MAX_PRODUCT_IMAGES } from "@/lib/product"

export type PhotoRow = { id: string; fileId: string }

export function ProductPhotos({ productId, photos }: { productId: string; photos: PhotoRow[] }) {
  const router = useRouter()
  const [busy, setBusy] = React.useState(false)
  const input = React.useRef<HTMLInputElement>(null)

  async function upload(files: FileList | null) {
    if (!files?.length) return
    setBusy(true)
    let added = 0
    for (const file of [...files].slice(0, MAX_PRODUCT_IMAGES - photos.length)) {
      try {
        const form = new FormData()
        form.set("image", await shrinkImage(file))
        const result = await addProductImage(productId, form)
        if (result.ok) added++
        else toast.error(result.message ?? "Could not add the photo")
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Could not add the photo")
      }
    }
    setBusy(false)
    if (input.current) input.current.value = ""
    if (added) router.refresh()
  }

  async function act(run: () => Promise<{ ok: boolean; message?: string }>) {
    setBusy(true)
    const result = await run()
    setBusy(false)
    if (!result.ok) toast.error(result.message ?? "Something went wrong")
    else router.refresh()
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-3">
        {photos.map((photo, index) => (
          <div key={photo.id} className="group relative size-28 overflow-hidden rounded-xl border border-[#DCE3F5] bg-[#F8FAFF]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/api/product-images/${photo.fileId}?size=thumb`} alt={`Product photo ${index + 1}`} className="size-full object-cover" />
            {index === 0 && <span className="absolute left-1.5 top-1.5 rounded-md bg-brand px-1.5 py-0.5 text-[10px] font-bold text-white">Main</span>}
            <div className="absolute inset-x-0 bottom-0 flex justify-end gap-1 bg-gradient-to-t from-black/50 to-transparent p-1.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
              {index !== 0 && (
                <button type="button" disabled={busy} onClick={() => void act(() => makePrimaryProductImage(photo.id))} aria-label="Make this the main photo" className="rounded-md bg-white/90 p-1 text-neutral-800 hover:bg-white"><Star className="size-3.5" /></button>
              )}
              <button type="button" disabled={busy} onClick={() => void act(() => removeProductImage(photo.id))} aria-label="Remove photo" className="rounded-md bg-white/90 p-1 text-red-700 hover:bg-white"><Trash2 className="size-3.5" /></button>
            </div>
          </div>
        ))}
        {photos.length < MAX_PRODUCT_IMAGES && (
          <button type="button" disabled={busy} onClick={() => input.current?.click()} className="flex size-28 flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-[#C7D1EE] bg-[#F8FAFF] text-xs font-semibold text-brand transition-colors hover:border-brand/50 hover:bg-[#F1F5FF]">
            {busy ? <Loader2 className="size-5 animate-spin" /> : <ImagePlus className="size-5" />}
            Add photo
          </button>
        )}
      </div>
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" multiple className="sr-only" onChange={(e) => void upload(e.target.files)} />
      <p className="text-[11px] text-neutral-500">Up to {MAX_PRODUCT_IMAGES} photos. They are shrunk automatically. The first one is shown in lists and emails.</p>
    </div>
  )
}
