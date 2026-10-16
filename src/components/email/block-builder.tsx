"use client"

import * as React from "react"
import { newId } from "@/lib/client-id"
import {
  DndContext, DragOverlay, KeyboardSensor, PointerSensor, closestCenter, useDraggable, useDroppable, useSensor, useSensors,
  type DragEndEvent, type DragOverEvent, type DragStartEvent,
} from "@dnd-kit/core"
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { ArrowDown, ArrowUp, Copy, GripVertical, Heading1, Image as ImageIcon, Minus, MousePointerClick, Plus, Space, Trash2, Type, type LucideIcon } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { renderBlocks, type EmailBlock } from "@/lib/campaign-design"

type BlockType = EmailBlock["type"]
const PALETTE: { type: BlockType; name: string; icon: LucideIcon }[] = [
  { type: "title", name: "Heading", icon: Heading1 },
  { type: "text", name: "Text", icon: Type },
  { type: "image", name: "Image", icon: ImageIcon },
  { type: "button", name: "Button", icon: MousePointerClick },
  { type: "divider", name: "Divider", icon: Minus },
  { type: "spacer", name: "Space", icon: Space },
]
const NAME = Object.fromEntries(PALETTE.map((item) => [item.type, item.name])) as Record<BlockType, string>
const END_ZONE = "canvas-end"
const MAX_BLOCKS = 100

function makeBlock(type: BlockType): EmailBlock {
  const id = newId()
  if (type === "title") return { id, type, text: "Your headline" }
  if (type === "text") return { id, type, text: "Write your message here." }
  if (type === "image") return { id, type, url: "", alt: "" }
  if (type === "button") return { id, type, label: "Explore now", url: "" }
  if (type === "spacer") return { id, type, height: 24 }
  return { id, type }
}

function PaletteChip({ item, onAdd }: { item: (typeof PALETTE)[number]; onAdd: (type: BlockType) => void }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: `palette:${item.type}` })
  const Icon = item.icon
  return (
    <button
      ref={setNodeRef}
      type="button"
      {...attributes}
      {...listeners}
      onClick={() => onAdd(item.type)}
      className={`flex touch-none items-center gap-2 rounded-xl border border-border bg-white px-3 py-2 text-xs font-semibold text-foreground shadow-[0_1px_2px_rgba(18,18,200,0.05)] transition-colors hover:border-brand hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-brand ${isDragging ? "opacity-40" : ""}`}
      aria-label={`Add ${item.name} block. Drag it onto the email, or press to add.`}
    >
      <Icon className="size-4 text-brand" />
      {item.name}
      <Plus className="size-3 text-muted-foreground" />
    </button>
  )
}

function BlockFields({ block, onChange }: { block: EmailBlock; onChange: (block: EmailBlock) => void }) {
  const field = "h-9 rounded-lg border-border bg-white text-sm"
  if (block.type === "title") return <Input aria-label="Heading text" value={block.text} maxLength={300} onChange={(e) => onChange({ ...block, text: e.target.value })} className={field} autoFocus />
  if (block.type === "text") return <Textarea aria-label="Text" value={block.text} maxLength={10000} onChange={(e) => onChange({ ...block, text: e.target.value })} className="min-h-28 rounded-lg border-border bg-white text-sm" autoFocus />
  if (block.type === "image") return <div className="grid gap-2 sm:grid-cols-2"><Input aria-label="Image URL" type="url" value={block.url} onChange={(e) => onChange({ ...block, url: e.target.value })} placeholder="https://example.com/image.jpg" className={field} autoFocus /><Input aria-label="Image description" value={block.alt} onChange={(e) => onChange({ ...block, alt: e.target.value })} placeholder="Describe the image" className={field} /></div>
  if (block.type === "button") return <div className="grid gap-2 sm:grid-cols-2"><Input aria-label="Button label" value={block.label} maxLength={100} onChange={(e) => onChange({ ...block, label: e.target.value })} placeholder="Button label" className={field} autoFocus /><Input aria-label="Button link" type="url" value={block.url} onChange={(e) => onChange({ ...block, url: e.target.value })} placeholder="https://example.com/offer" className={field} /></div>
  if (block.type === "spacer") return <div className="flex items-center gap-3"><Label htmlFor={`h-${block.id}`} className="text-xs">Height</Label><Input id={`h-${block.id}`} type="number" min={8} max={100} value={block.height} onChange={(e) => onChange({ ...block, height: Math.min(100, Math.max(8, Number(e.target.value) || 8)) })} className={`${field} w-24`} /><span className="text-xs text-muted-foreground">pixels</span></div>
  return <p className="text-xs text-muted-foreground">A thin line to separate sections. Nothing to edit.</p>
}

function CanvasBlock({ block, index, count, selected, showInsertLine, onSelect, onChange, onRemove, onDuplicate, onMove }: {
  block: EmailBlock; index: number; count: number; selected: boolean; showInsertLine: boolean
  onSelect: () => void; onChange: (block: EmailBlock) => void; onRemove: () => void; onDuplicate: () => void; onMove: (to: number) => void
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: block.id })
  const html = React.useMemo(() => renderBlocks([block]), [block])
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={isDragging ? "relative z-10 opacity-60" : "relative"}>
      {showInsertLine && <div aria-hidden className="absolute -top-1.5 left-0 right-0 z-10 h-1 rounded-full bg-brand" />}
      <div
        onClick={onSelect}
        className={`group relative cursor-pointer rounded-xl border-2 bg-white transition-colors ${selected ? "border-brand shadow-[0_8px_24px_-12px_rgba(18,18,200,0.45)]" : "border-transparent hover:border-brand-200"}`}
      >
        <button
          ref={setActivatorNodeRef}
          type="button"
          {...attributes}
          {...listeners}
          onClick={(event) => event.stopPropagation()}
          aria-label={`Drag to reorder ${NAME[block.type]} block`}
          className={`absolute -left-3 top-3 z-10 flex size-7 touch-none cursor-grab items-center justify-center rounded-lg border border-border bg-white text-muted-foreground shadow-sm transition-opacity hover:text-brand focus-visible:opacity-100 active:cursor-grabbing ${selected ? "opacity-100" : "opacity-0 group-hover:opacity-100"}`}
        >
          <GripVertical className="size-4" />
        </button>
        <div className={`absolute -top-3 right-3 z-10 flex gap-0.5 rounded-lg border border-border bg-white p-0.5 shadow-sm transition-opacity ${selected ? "opacity-100" : "opacity-0 group-hover:opacity-100 focus-within:opacity-100"}`}>
          <button type="button" aria-label="Move up" disabled={index === 0} onClick={(e) => { e.stopPropagation(); onMove(index - 1) }} className="rounded-md p-1.5 text-muted-foreground hover:bg-brand-50 hover:text-brand disabled:opacity-30"><ArrowUp className="size-3.5" /></button>
          <button type="button" aria-label="Move down" disabled={index === count - 1} onClick={(e) => { e.stopPropagation(); onMove(index + 1) }} className="rounded-md p-1.5 text-muted-foreground hover:bg-brand-50 hover:text-brand disabled:opacity-30"><ArrowDown className="size-3.5" /></button>
          <button type="button" aria-label="Duplicate block" onClick={(e) => { e.stopPropagation(); onDuplicate() }} className="rounded-md p-1.5 text-muted-foreground hover:bg-brand-50 hover:text-brand"><Copy className="size-3.5" /></button>
          <button type="button" aria-label="Delete block" onClick={(e) => { e.stopPropagation(); onRemove() }} className="rounded-md p-1.5 text-muted-foreground hover:bg-red-50 hover:text-red-600"><Trash2 className="size-3.5" /></button>
        </div>
        {/* The block exactly as it will appear in the email. Links inside are inert while editing. */}
        <div className="pointer-events-none select-none px-5 pt-5" dangerouslySetInnerHTML={{ __html: html }} />
        {selected && (
          <div className="mx-3 mb-3 rounded-lg bg-brand-50 p-3" onClick={(event) => event.stopPropagation()}>
            <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-brand-700">{NAME[block.type]} settings</p>
            <BlockFields block={block} onChange={onChange} />
          </div>
        )}
      </div>
    </div>
  )
}

function EndZone({ active, isOver }: { active: boolean; isOver: boolean }) {
  const { setNodeRef } = useDroppable({ id: END_ZONE })
  return <div ref={setNodeRef} className={`mt-1 rounded-xl border-2 border-dashed px-4 py-5 text-center text-xs font-medium transition-colors ${isOver ? "border-brand bg-brand-100 text-brand-700" : active ? "border-brand-200 bg-brand-50 text-brand-700" : "border-transparent text-transparent"}`}>Drop here to add at the end</div>
}

/**
 * The email as a canvas of blocks. Drag blocks by their handle to reorder, drag
 * a block type in from the top (or just click it), and click any block to edit.
 */
export function BlockBuilder({ blocks, onChange }: { blocks: EmailBlock[]; onChange: (blocks: EmailBlock[]) => void }) {
  const [selectedId, setSelectedId] = React.useState<string | null>(null)
  const [dragging, setDragging] = React.useState<{ kind: "palette"; type: BlockType } | { kind: "block"; id: string } | null>(null)
  const [overId, setOverId] = React.useState<string | null>(null)
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const insert = (type: BlockType, at?: number) => {
    if (blocks.length >= MAX_BLOCKS) return
    const block = makeBlock(type)
    const selectedIndex = selectedId ? blocks.findIndex((item) => item.id === selectedId) : -1
    const index = at ?? (selectedIndex >= 0 ? selectedIndex + 1 : blocks.length)
    const next = [...blocks]
    next.splice(index, 0, block)
    onChange(next)
    setSelectedId(block.id)
  }
  const update = (block: EmailBlock) => onChange(blocks.map((item) => (item.id === block.id ? block : item)))
  const remove = (id: string) => { onChange(blocks.filter((item) => item.id !== id)); if (selectedId === id) setSelectedId(null) }
  const duplicate = (id: string) => {
    const index = blocks.findIndex((item) => item.id === id)
    if (index < 0 || blocks.length >= MAX_BLOCKS) return
    const copy = { ...blocks[index], id: newId() } as EmailBlock
    const next = [...blocks]; next.splice(index + 1, 0, copy); onChange(next); setSelectedId(copy.id)
  }
  const move = (id: string, to: number) => {
    const from = blocks.findIndex((item) => item.id === id)
    if (from < 0 || to < 0 || to >= blocks.length) return
    onChange(arrayMove(blocks, from, to))
  }

  const onDragStart = (event: DragStartEvent) => {
    const id = String(event.active.id)
    setDragging(id.startsWith("palette:") ? { kind: "palette", type: id.slice(8) as BlockType } : { kind: "block", id })
  }
  const onDragOver = (event: DragOverEvent) => setOverId(event.over ? String(event.over.id) : null)
  const onDragEnd = (event: DragEndEvent) => {
    const active = String(event.active.id)
    const over = event.over ? String(event.over.id) : null
    setDragging(null); setOverId(null)
    if (active.startsWith("palette:")) {
      // Dropped anywhere on the canvas: before the block it landed on, or at the end.
      const type = active.slice(8) as BlockType
      const at = over && over !== END_ZONE ? blocks.findIndex((item) => item.id === over) : blocks.length
      insert(type, at >= 0 ? at : blocks.length)
      return
    }
    if (!over || over === active) return
    const from = blocks.findIndex((item) => item.id === active)
    const to = over === END_ZONE ? blocks.length - 1 : blocks.findIndex((item) => item.id === over)
    if (from >= 0 && to >= 0) onChange(arrayMove(blocks, from, to))
  }

  const paletteDrag = dragging?.kind === "palette"
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragStart={onDragStart} onDragOver={onDragOver} onDragEnd={onDragEnd} onDragCancel={() => { setDragging(null); setOverId(null) }}>
      <div className="space-y-3">
        <div>
          <p className="text-xs font-semibold text-foreground">Add a block</p>
          <p className="text-[11px] text-muted-foreground">Drag one onto your email, or click to add it below the selected block.</p>
        </div>
        <div className="flex flex-wrap gap-2">{PALETTE.map((item) => <PaletteChip key={item.type} item={item} onAdd={(type) => insert(type)} />)}</div>
        <div className="rounded-2xl bg-brand-50 p-4 sm:p-6" onClick={() => setSelectedId(null)}>
          <div className="mx-auto max-w-[640px] rounded-xl bg-white p-3 shadow-[0_8px_30px_-16px_rgba(18,18,200,0.35)] ring-1 ring-border">
            {blocks.length === 0 ? (
              <EmptyCanvas isOver={overId === END_ZONE} />
            ) : (
              <SortableContext items={blocks.map((block) => block.id)} strategy={verticalListSortingStrategy}>
                <div className="space-y-2.5 pl-3 pt-3">
                  {blocks.map((block, index) => (
                    <CanvasBlock key={block.id} block={block} index={index} count={blocks.length} selected={selectedId === block.id}
                      showInsertLine={paletteDrag && overId === block.id}
                      onSelect={() => setSelectedId(block.id)} onChange={update} onRemove={() => remove(block.id)} onDuplicate={() => duplicate(block.id)} onMove={(to) => move(block.id, to)} />
                  ))}
                </div>
                <EndZone active={!!dragging} isOver={overId === END_ZONE} />
              </SortableContext>
            )}
          </div>
        </div>
      </div>
      <DragOverlay dropAnimation={{ duration: 180 }}>
        {dragging?.kind === "palette" ? (() => { const item = PALETTE.find((p) => p.type === dragging.type)!; const Icon = item.icon; return <div className="flex items-center gap-2 rounded-xl border border-brand bg-white px-3 py-2 text-xs font-semibold text-foreground shadow-lg"><Icon className="size-4 text-brand" />{item.name}</div> })()
          : dragging?.kind === "block" ? <div className="rounded-xl border-2 border-brand bg-white px-4 py-3 text-xs font-semibold text-brand shadow-xl">{NAME[blocks.find((b) => b.id === dragging.id)?.type ?? "text"]} block</div> : null}
      </DragOverlay>
    </DndContext>
  )
}

function EmptyCanvas({ isOver }: { isOver: boolean }) {
  const { setNodeRef } = useDroppable({ id: END_ZONE })
  return (
    <div ref={setNodeRef} className={`flex min-h-56 flex-col items-center justify-center rounded-xl border-2 border-dashed p-6 text-center transition-colors ${isOver ? "border-brand bg-brand-100" : "border-brand-200 bg-brand-50/50"}`}>
      <Plus className="size-7 text-brand" />
      <p className="mt-3 text-sm font-bold text-foreground">Start building your email</p>
      <p className="mt-1 max-w-64 text-xs text-muted-foreground">Drag a block here, or click a block above to add it.</p>
    </div>
  )
}
