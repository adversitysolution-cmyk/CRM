"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ImagePlus, Loader2, Plus, Trash2, X } from "lucide-react"
import { toast } from "sonner"
import { addProductImage, archiveProductField, createProductField, createProductType, saveProduct } from "@/actions/products"
import { shrinkImage } from "@/lib/client-image"
import { CUSTOM_FIELD_TYPES, type CustomFieldTypeName } from "@/lib/custom-fields"
import { MAX_PRODUCT_IMAGES, MAX_VARIANTS, variantLabel, type ProductFieldDef } from "@/lib/product"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

const inputClass = "h-10 rounded-xl border-[#C7D1EE] bg-white text-sm text-foreground"
const NONE = "none"
const NEW_TYPE = "__new__"

export type VariantDraft = { id?: string; optionValues: Record<string, string>; sku: string; price: string; cost: string; openingStock: string }
export type ProductDraft = { id?: string; name: string; typeId: string | null; lowStockAt: string; description: string; productUrl: string; warrantyMonths: string; specValues: Record<string, unknown>; variants: VariantDraft[] }

const KIND_LABEL: Record<CustomFieldTypeName, string> = {
  TEXT: "Text (any words)",
  NUMBER: "Number",
  DATE: "Date",
  SELECT: "Choose one from a list",
  MULTI_SELECT: "Choose several from a list",
}

export function ProductForm({
  initial,
  types: initialTypes,
  fields: initialFields,
  suggestions,
}: {
  initial: ProductDraft
  types: { id: string; name: string }[]
  fields: ProductFieldDef[]
  suggestions: Record<string, string[]>
}) {
  const router = useRouter()
  const [draft, setDraft] = React.useState(initial)
  const [types, setTypes] = React.useState(initialTypes)
  const [fields, setFields] = React.useState(initialFields)
  const [pending, startTransition] = React.useTransition()
  const [error, setError] = React.useState<string | null>(null)
  const [newType, setNewType] = React.useState<string | null>(null)
  const [adding, setAdding] = React.useState<"detail" | "option" | null>(null)
  const [removing, setRemoving] = React.useState<ProductFieldDef | null>(null)
  const [photos, setPhotos] = React.useState<{ file: File; url: string }[]>([])
  const photoInput = React.useRef<HTMLInputElement>(null)

  const typeFields = fields.filter((field) => field.productTypeId === draft.typeId)
  const specFields = typeFields.filter((field) => !field.variantOption)
  const optionFields = typeFields.filter((field) => field.variantOption)
  const hasOptions = optionFields.length > 0

  function update(patch: Partial<ProductDraft>) {
    setDraft((current) => ({ ...current, ...patch }))
  }
  function updateVariant(index: number, patch: Partial<VariantDraft>) {
    setDraft((current) => ({ ...current, variants: current.variants.map((variant, i) => (i === index ? { ...variant, ...patch } : variant)) }))
  }

  async function chooseType(value: string) {
    if (value === NEW_TYPE) return setNewType("")
    setAdding(null)
    update({ typeId: value === NONE ? null : value, specValues: {} })
  }

  function saveType() {
    startTransition(async () => {
      const result = await createProductType(newType ?? "")
      if (!result.ok || !result.data) {
        setError(result.ok ? "Could not save the type" : (result.message ?? "Could not save the type"))
        return
      }
      const created = result.data
      setTypes((current) => (current.some((type) => type.id === created.id) ? current : [...current, created].sort((a, b) => a.name.localeCompare(b.name))))
      setNewType(null)
      setError(null)
      update({ typeId: created.id, specValues: {} })
    })
  }

  async function addPendingPhotos(files: FileList | null) {
    if (!files?.length) return
    const added: { file: File; url: string }[] = []
    for (const file of [...files].slice(0, MAX_PRODUCT_IMAGES - photos.length)) {
      try {
        const small = await shrinkImage(file)
        added.push({ file: small, url: URL.createObjectURL(small) })
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Could not use that photo")
      }
    }
    setPhotos((current) => [...current, ...added])
    if (photoInput.current) photoInput.current.value = ""
  }

  function confirmRemoveField() {
    const field = removing
    if (!field) return
    startTransition(async () => {
      const result = await archiveProductField(field.id)
      setRemoving(null)
      if (!result.ok) {
        toast.error(result.message ?? "Could not remove it")
        return
      }
      setFields((current) => current.filter((item) => item.id !== field.id))
      setDraft((current) => {
        const specValues = Object.fromEntries(Object.entries(current.specValues).filter(([key]) => key !== field.key))
        return { ...current, specValues, variants: current.variants.map((variant) => ({ ...variant, optionValues: Object.fromEntries(Object.entries(variant.optionValues).filter(([key]) => key !== field.key)) })) }
      })
      toast.success(`"${field.label}" removed`)
    })
  }

  function submit(event: React.FormEvent) {
    event.preventDefault()
    setError(null)
    startTransition(async () => {
      const result = await saveProduct({
        ...draft,
        // A product without options has exactly one version, whatever the form still holds.
        variants: hasOptions ? draft.variants : draft.variants.slice(0, 1),
      })
      if (!result.ok || !result.data) {
        setError(result.ok ? "Could not save the product" : (result.message ?? "Could not save the product"))
        return
      }
      if (draft.id) {
        toast.success("Product saved")
        router.refresh()
        return
      }
      let failed = 0
      for (const photo of photos) {
        const form = new FormData()
        form.set("image", photo.file)
        const upload = await addProductImage(result.data.id, form)
        if (!upload.ok) failed++
      }
      if (failed) toast.error(`${failed} photo(s) could not be added. Open the product to add them again`)
      toast.success("Product added")
      router.push("/dashboard/products")
    })
  }

  return (
    <form onSubmit={submit} className="space-y-6" noValidate>
      {error && (
        <Alert variant="destructive" className="border-red-200 bg-red-50/80 text-xs text-red-800">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <section className="space-y-4 rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs">
        <div className="space-y-1.5">
          <Label htmlFor="p-name" className="text-xs font-semibold text-neutral-700">Name</Label>
          <Input id="p-name" value={draft.name} onChange={(e) => update({ name: e.target.value })} placeholder="For example: MacBook Air M1" maxLength={120} autoFocus={!draft.id} className={inputClass} />
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs font-semibold text-neutral-700">Type</Label>
          {newType !== null ? (
            <div className="flex items-center gap-2">
              <Input value={newType} onChange={(e) => setNewType(e.target.value)} placeholder="For example: Laptop" maxLength={60} aria-label="New type name" autoFocus className={inputClass} />
              <Button type="button" onClick={saveType} disabled={pending || !newType.trim()} className="h-10 rounded-xl bg-brand text-xs font-semibold text-white hover:bg-brand-700">Save type</Button>
              <button type="button" onClick={() => setNewType(null)} aria-label="Cancel new type" className="text-neutral-400 hover:text-neutral-700"><X className="size-4" /></button>
            </div>
          ) : (
            <Select value={draft.typeId ?? NONE} onValueChange={(value) => void chooseType(value)}>
              <SelectTrigger className={inputClass}><SelectValue /></SelectTrigger>
              <SelectContent className="rounded-xl border-[#DCE3F5] bg-white">
                <SelectItem value={NONE} className="text-xs text-neutral-500">No type</SelectItem>
                {types.map((type) => <SelectItem key={type.id} value={type.id} className="text-xs">{type.name}</SelectItem>)}
                <SelectItem value={NEW_TYPE} className="text-xs font-semibold text-brand">+ New type…</SelectItem>
              </SelectContent>
            </Select>
          )}
          <p className="text-[11px] text-neutral-500">A type decides which details and options its products have, like Chip and RAM for a Laptop.</p>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="p-desc" className="text-xs font-semibold text-neutral-700">Description</Label>
          <Textarea id="p-desc" value={draft.description} onChange={(e) => update({ description: e.target.value })} rows={3} maxLength={2000} className="rounded-xl border-[#C7D1EE] bg-white text-sm" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="p-url" className="text-xs font-semibold text-neutral-700">Link to this product on your website</Label>
          <Input id="p-url" value={draft.productUrl} onChange={(e) => update({ productUrl: e.target.value })} placeholder="https://yourshop.com/macbook-air" maxLength={500} className={inputClass} />
          <p className="text-[11px] text-neutral-500">Optional. Used in messages so customers can open the product.</p>
        </div>
      </section>

      {!draft.id && (
        <section className="space-y-3 rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs">
          <div>
            <h2 className="text-sm font-bold text-foreground">Photos <span className="font-medium text-neutral-400">(optional)</span></h2>
            <p className="text-[11px] text-neutral-500">Add pictures of the product. You can also add or change them later.</p>
          </div>
          <div className="flex flex-wrap gap-3">
            {photos.map((photo, index) => (
              <div key={photo.url} className="relative size-24 overflow-hidden rounded-xl border border-[#DCE3F5] bg-[#F8FAFF]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photo.url} alt={`Photo ${index + 1}`} className="size-full object-cover" />
                {index === 0 && <span className="absolute left-1.5 top-1.5 rounded-md bg-brand px-1.5 py-0.5 text-[10px] font-bold text-white">Main</span>}
                <button type="button" onClick={() => setPhotos((current) => current.filter((item) => item.url !== photo.url))} aria-label={`Remove photo ${index + 1}`} className="absolute right-1 top-1 rounded-md bg-white/90 p-1 text-red-700 hover:bg-white"><X className="size-3.5" /></button>
              </div>
            ))}
            {photos.length < MAX_PRODUCT_IMAGES && (
              <button type="button" onClick={() => photoInput.current?.click()} className="flex size-24 flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-[#C7D1EE] bg-[#F8FAFF] text-xs font-semibold text-brand transition-colors hover:border-brand/50 hover:bg-[#F1F5FF]">
                <ImagePlus className="size-5" /> Add photo
              </button>
            )}
          </div>
          <input ref={photoInput} type="file" accept="image/png,image/jpeg,image/webp" multiple className="sr-only" onChange={(e) => void addPendingPhotos(e.target.files)} />
        </section>
      )}

      {draft.typeId && (
        <section className="space-y-4 rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs">
          <div>
            <h2 className="text-sm font-bold text-foreground">Details</h2>
            <p className="text-[11px] text-neutral-500">Facts that are the same for every version of this product, for example Chip: M1 or Screen: 13.3 inch.</p>
          </div>
          {specFields.map((field) => (
            <div key={field.key} className="flex items-end gap-2">
              <div className="flex-1"><SpecInput field={field} value={draft.specValues[field.key]} onChange={(value) => update({ specValues: { ...draft.specValues, [field.key]: value } })} /></div>
              <button type="button" onClick={() => setRemoving(field)} aria-label={`Remove ${field.label}`} title={`Remove ${field.label}`} className="mb-2 text-neutral-400 hover:text-red-600"><Trash2 className="size-4" /></button>
            </div>
          ))}
          {specFields.length === 0 && adding !== "detail" && <p className="text-xs text-neutral-500">No details yet. Add the facts you want to record for every {types.find((type) => type.id === draft.typeId)?.name ?? "product"}.</p>}
          {adding === "detail" ? (
            <NewField typeId={draft.typeId} variantOption={false} onCancel={() => setAdding(null)} onCreated={(field) => { setFields((current) => [...current, field]); setAdding(null) }} />
          ) : (
            <button type="button" onClick={() => setAdding("detail")} className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"><Plus className="size-3.5" /> Add detail</button>
          )}
        </section>
      )}

      <section className="space-y-4 rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs">
        <div>
          <h2 className="text-sm font-bold text-foreground">{hasOptions ? "Versions and prices" : "Price"}</h2>
          <p className="mt-0.5 text-[11px] leading-relaxed text-neutral-500">
            Some products come in different versions, such as a laptop with 8 GB or 16 GB of RAM, or a sofa in different colours. They all stay <strong>one product</strong>, and each version gets its own price{" "}
            (and its own stock, coming next).
          </p>
        </div>

        {hasOptions ? (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-neutral-700">Options that change:</span>
              {optionFields.map((field) => (
                <span key={field.key} className="inline-flex items-center gap-1 rounded-full border border-[#C7D1EE] bg-[#F5F8FF] py-0.5 pl-3 pr-1.5 text-xs font-semibold text-brand-700">
                  {field.label}
                  <button type="button" onClick={() => setRemoving(field)} aria-label={`Remove ${field.label}`} className="rounded-full p-0.5 text-neutral-400 hover:bg-red-50 hover:text-red-600"><X className="size-3" /></button>
                </span>
              ))}
              {adding !== "option" && <button type="button" onClick={() => setAdding("option")} className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"><Plus className="size-3.5" /> Add option</button>}
            </div>
            <div className="space-y-3">
              {draft.variants.map((variant, index) => {
                const label = variantLabel(optionFields, variant.optionValues)
                return (
                  <div key={variant.id ?? index} className="space-y-3 rounded-xl border border-[#E5EBFA] bg-[#F8FAFF] p-3">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-bold text-foreground">Version {index + 1}{label ? <span className="font-medium text-neutral-500">: {label}</span> : null}</p>
                      <button type="button" disabled={draft.variants.length <= 1} onClick={() => update({ variants: draft.variants.filter((_, i) => i !== index) })} aria-label={`Remove version ${index + 1}`} className="text-neutral-400 hover:text-red-600 disabled:opacity-30"><Trash2 className="size-4" /></button>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      {optionFields.map((field) => (
                        <div key={field.key} className="space-y-1">
                          <Label className="text-[11px] font-semibold text-neutral-600">{field.label}</Label>
                          <Input
                            value={variant.optionValues[field.key] ?? ""}
                            onChange={(e) => updateVariant(index, { optionValues: { ...variant.optionValues, [field.key]: e.target.value } })}
                            list={`options-${field.key}`}
                            maxLength={60}
                            placeholder={field.label === "RAM" ? "8 GB" : ""}
                            aria-label={`${field.label} for version ${index + 1}`}
                            className={inputClass}
                          />
                          <datalist id={`options-${field.key}`}>{(suggestions[field.key] ?? []).map((value) => <option key={value} value={value} />)}</datalist>
                        </div>
                      ))}
                      <div className="space-y-1">
                        <Label className="text-[11px] font-semibold text-neutral-600">Price (₹)</Label>
                        <Input value={variant.price} onChange={(e) => updateVariant(index, { price: e.target.value })} inputMode="decimal" aria-label={`Price for version ${index + 1}`} className={inputClass} />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px] font-semibold text-neutral-600">Cost (₹, optional)</Label>
                        <Input value={variant.cost} onChange={(e) => updateVariant(index, { cost: e.target.value })} inputMode="decimal" aria-label={`Cost for version ${index + 1}`} className={inputClass} />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px] font-semibold text-neutral-600">SKU (optional)</Label>
                        <Input value={variant.sku} onChange={(e) => updateVariant(index, { sku: e.target.value })} maxLength={60} aria-label={`SKU for version ${index + 1}`} className={inputClass} />
                      </div>
                      {!variant.id && (
                        <div className="space-y-1">
                          <Label className="text-[11px] font-semibold text-neutral-600">Stock to start with</Label>
                          <Input value={variant.openingStock} onChange={(e) => updateVariant(index, { openingStock: e.target.value })} inputMode="numeric" placeholder="0" aria-label={`Starting stock for version ${index + 1}`} className={inputClass} />
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
              {draft.variants.length < MAX_VARIANTS && (
                <button type="button" onClick={() => update({ variants: [...draft.variants, { optionValues: {}, sku: "", price: "", cost: "", openingStock: "" }] })} className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"><Plus className="size-3.5" /> Add another version</button>
              )}
              <p className="text-[11px] text-neutral-500">Add one row for every combination you sell, for example 8 GB with 256 GB, and 16 GB with 512 GB.</p>
            </div>
          </>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="p-price" className="text-xs font-semibold text-neutral-700">Price (₹)</Label>
                <Input id="p-price" value={draft.variants[0]?.price ?? ""} onChange={(e) => updateVariant(0, { price: e.target.value })} inputMode="decimal" placeholder="For example: 60000" className={inputClass} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="p-cost" className="text-xs font-semibold text-neutral-700">Cost (₹, optional)</Label>
                <Input id="p-cost" value={draft.variants[0]?.cost ?? ""} onChange={(e) => updateVariant(0, { cost: e.target.value })} inputMode="decimal" placeholder="What one costs you" className={inputClass} />
                <p className="text-[11px] text-neutral-500">Only you see this. With it, each sale shows its profit.</p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="p-sku" className="text-xs font-semibold text-neutral-700">SKU (optional)</Label>
                <Input id="p-sku" value={draft.variants[0]?.sku ?? ""} onChange={(e) => updateVariant(0, { sku: e.target.value })} maxLength={60} className={inputClass} />
              </div>
              {!draft.variants[0]?.id && (
                <div className="space-y-1.5">
                  <Label htmlFor="p-stock" className="text-xs font-semibold text-neutral-700">Stock to start with</Label>
                  <Input id="p-stock" value={draft.variants[0]?.openingStock ?? ""} onChange={(e) => updateVariant(0, { openingStock: e.target.value })} inputMode="numeric" placeholder="0" className={inputClass} />
                </div>
              )}
            </div>
            {draft.typeId ? (
              adding !== "option" && (
                <div className="rounded-xl border border-dashed border-[#C7D1EE] bg-[#F8FAFF] p-3">
                  <p className="text-xs font-semibold text-neutral-700">Does it come in different versions?</p>
                  <p className="mt-0.5 text-[11px] text-neutral-500">For example different RAM, storage or colour. Add an option and you can enter a price for each version.</p>
                  <button type="button" onClick={() => setAdding("option")} className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"><Plus className="size-3.5" /> Add an option like RAM or Colour</button>
                </div>
              )
            ) : (
              <p className="text-[11px] text-neutral-500">Choose a type above if this product comes in different versions.</p>
            )}
          </>
        )}

        <div className="grid gap-4 border-t border-[#EEF2FB] pt-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="p-low" className="text-xs font-semibold text-neutral-700">Warn me when stock is at or below</Label>
            <Input id="p-low" value={draft.lowStockAt} onChange={(e) => update({ lowStockAt: e.target.value })} inputMode="numeric" className={inputClass} />
            <p className="text-[11px] text-neutral-500">A version at this number or lower shows as <strong>Low</strong>.{draft.id ? " Change the stock itself from the Stock section above." : ""}</p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="p-warranty" className="text-xs font-semibold text-neutral-700">Warranty (months)</Label>
            <Input id="p-warranty" value={draft.warrantyMonths} onChange={(e) => update({ warrantyMonths: e.target.value })} inputMode="numeric" placeholder="12" maxLength={3} className={inputClass} />
            <p className="text-[11px] text-neutral-500">Optional. Each sale records when its warranty ends, and customers see it on their receipt. Leave blank if you promise none.</p>
          </div>
        </div>

        {adding === "option" && draft.typeId && (
          <NewField typeId={draft.typeId} variantOption onCancel={() => setAdding(null)} onCreated={(field) => { setFields((current) => [...current, field]); setAdding(null) }} />
        )}
      </section>

      <div className="flex gap-2">
        <Button asChild variant="outline" className="rounded-xl border-[#C7D1EE] bg-white text-xs font-semibold hover:bg-[#ECF1FF]"><Link href="/dashboard/products">Cancel</Link></Button>
        <Button type="submit" disabled={pending || !draft.name.trim() || adding !== null} className="rounded-xl bg-brand text-xs font-semibold text-white hover:bg-brand-700">
          {pending ? <Loader2 className="size-4 animate-spin" /> : draft.id ? "Save changes" : "Add product"}
        </Button>
      </div>
      {adding !== null && <p className="text-[11px] text-amber-700">Save or close the new {adding} above before saving the product.</p>}

      <AlertDialog open={!!removing} onOpenChange={(open) => !open && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {removing?.label}?</AlertDialogTitle>
            <AlertDialogDescription>
              It will disappear from every {types.find((type) => type.id === draft.typeId)?.name ?? "product"} product. {removing?.variantOption && optionFields.length === 1 && draft.variants.length > 1 ? "Because it is the only option, your versions will be merged into one. " : ""}
              Answers already saved are kept out of sight, not erased.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction onClick={confirmRemoveField} disabled={pending}>Remove</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </form>
  )
}

function SpecInput({ field, value, onChange }: { field: ProductFieldDef; value: unknown; onChange: (value: unknown) => void }) {
  const id = `spec-${field.key}`
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-xs font-semibold text-neutral-700">{field.label}</Label>
      {field.type === "SELECT" ? (
        <Select value={typeof value === "string" && value ? value : NONE} onValueChange={(next) => onChange(next === NONE ? "" : next)}>
          <SelectTrigger id={id} className={inputClass}><SelectValue /></SelectTrigger>
          <SelectContent className="rounded-xl border-[#DCE3F5] bg-white">
            <SelectItem value={NONE} className="text-xs text-neutral-500">Not set</SelectItem>
            {field.options.map((option) => <SelectItem key={option} value={option} className="text-xs">{option}</SelectItem>)}
          </SelectContent>
        </Select>
      ) : field.type === "MULTI_SELECT" ? (
        <div id={id} className="flex flex-wrap gap-2">
          {field.options.map((option) => {
            const chosen = Array.isArray(value) && value.includes(option)
            return (
              <button key={option} type="button" aria-pressed={chosen} onClick={() => onChange(chosen ? (value as string[]).filter((item) => item !== option) : [...(Array.isArray(value) ? value : []), option])} className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${chosen ? "border-brand bg-brand text-white" : "border-[#C7D1EE] bg-white text-neutral-700 hover:bg-[#ECF1FF]"}`}>{option}</button>
            )
          })}
        </div>
      ) : (
        <Input id={id} type={field.type === "DATE" ? "date" : "text"} inputMode={field.type === "NUMBER" ? "decimal" : undefined} value={typeof value === "string" || typeof value === "number" ? String(value) : ""} onChange={(e) => onChange(e.target.value)} className={inputClass} />
      )}
    </div>
  )
}

function NewField({ typeId, variantOption, onCancel, onCreated }: { typeId: string; variantOption: boolean; onCancel: () => void; onCreated: (field: ProductFieldDef) => void }) {
  const [label, setLabel] = React.useState("")
  const [type, setType] = React.useState<CustomFieldTypeName>("TEXT")
  const [optionsText, setOptionsText] = React.useState("")
  const [error, setError] = React.useState<string | null>(null)
  const [pending, startTransition] = React.useTransition()
  const choice = !variantOption && (type === "SELECT" || type === "MULTI_SELECT")

  function save() {
    setError(null)
    startTransition(async () => {
      const result = await createProductField({
        typeId,
        variantOption,
        label,
        type: variantOption ? "TEXT" : type,
        options: choice ? optionsText.split(/[,\n]/).map((option) => option.trim()).filter(Boolean) : [],
      })
      if (!result.ok || !result.data) {
        setError(result.ok ? "Could not save" : (result.message ?? "Could not save"))
        return
      }
      toast.success(`"${result.data.label}" added`)
      onCreated(result.data)
    })
  }

  return (
    <div className="space-y-3 rounded-xl border border-dashed border-brand/40 bg-white p-3">
      <div className="flex items-center justify-between">
        <p className="text-xs font-bold text-brand">{variantOption ? "New option" : "New detail"}</p>
        <button type="button" onClick={onCancel} aria-label="Cancel" className="text-neutral-400 hover:text-neutral-700"><X className="size-4" /></button>
      </div>
      <div className="space-y-1.5">
        <Label className="text-xs font-semibold text-neutral-700">{variantOption ? "What changes between versions?" : "What do you want to record?"}</Label>
        <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder={variantOption ? "For example: RAM" : "For example: Chip"} maxLength={60} aria-label="Name" className={inputClass} />
      </div>
      {!variantOption && (
        <div className="space-y-1.5">
          <Label className="text-xs font-semibold text-neutral-700">What kind of answer is it?</Label>
          <Select value={type} onValueChange={(next) => setType(next as CustomFieldTypeName)}>
            <SelectTrigger aria-label="Kind of answer" className={inputClass}><SelectValue /></SelectTrigger>
            <SelectContent className="rounded-xl border-[#DCE3F5] bg-white">
              {CUSTOM_FIELD_TYPES.map((item) => <SelectItem key={item} value={item} className="text-xs">{KIND_LABEL[item]}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      )}
      {choice && <Input value={optionsText} onChange={(e) => setOptionsText(e.target.value)} placeholder="Choices, separated by commas" aria-label="Choices" className={inputClass} />}
      {variantOption && <p className="text-[11px] text-neutral-500">You type the value for each version (like 8 GB or 16 GB). Earlier values are suggested so spelling stays the same.</p>}
      {error && <p className="text-[11px] text-red-600">{error}</p>}
      <Button type="button" onClick={save} disabled={pending || !label.trim()} className="h-9 rounded-xl bg-brand px-4 text-xs font-semibold text-white hover:bg-brand-700">
        {pending ? <Loader2 className="size-4 animate-spin" /> : variantOption ? "Save option" : "Save detail"}
      </Button>
    </div>
  )
}
