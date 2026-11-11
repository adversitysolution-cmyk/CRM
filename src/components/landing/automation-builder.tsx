"use client"

import * as React from "react"
import { Clock3, GitBranch, Hand, Mail, MousePointerClick, Send, Zap } from "lucide-react"
import { SectionHeading } from "./section-heading"
import { Reveal } from "./reveal"

type NodeDef = { id: string; x: number; y: number; w: number; label: string; hint: string; tone: string; icon: typeof Mail }

const W = 780
const H = 400
const INITIAL: NodeDef[] = [
  { id: "trigger", x: 20, y: 40, w: 210, label: "Form submitted", hint: "Starts the journey", tone: "#1212C8", icon: Zap },
  { id: "wait", x: 20, y: 210, w: 210, label: "Wait 10 minutes", hint: "Feels personal", tone: "#6B7280", icon: Clock3 },
  { id: "email", x: 290, y: 120, w: 240, label: "Send thank-you email", hint: "Your design, their name", tone: "#2563EB", icon: Mail },
  { id: "check", x: 290, y: 290, w: 240, label: "Did they click?", hint: "Branches on what they do", tone: "#7C3AED", icon: GitBranch },
  { id: "yes", x: 566, y: 100, w: 200, label: "Create a follow-up", hint: "A telecaller is alerted", tone: "#059669", icon: MousePointerClick },
  { id: "no", x: 566, y: 280, w: 200, label: "Send a reminder", hint: "A nudge in 2 days", tone: "#D97706", icon: Send },
]
const EDGES: [string, string, string?][] = [
  ["trigger", "wait"],
  ["wait", "email"],
  ["email", "check"],
  ["check", "yes", "Yes"],
  ["check", "no", "No"],
]
const NODE_H = 66

export function AutomationBuilder() {
  const frame = React.useRef<HTMLDivElement>(null)
  const [scale, setScale] = React.useState(1)
  const [nodes, setNodes] = React.useState(INITIAL)
  const [dragging, setDragging] = React.useState<string | null>(null)
  const drag = React.useRef<{ id: string; dx: number; dy: number } | null>(null)
  const [touched, setTouched] = React.useState(false)

  React.useEffect(() => {
    const element = frame.current
    if (!element) return
    const update = () => setScale(Math.min(1, element.clientWidth / W))
    update()
    const observer = new ResizeObserver(update)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const byId = React.useMemo(() => new Map(nodes.map((node) => [node.id, node])), [nodes])

  function onPointerDown(event: React.PointerEvent, id: string) {
    const node = byId.get(id)
    const rect = frame.current?.getBoundingClientRect()
    if (!node || !rect) return
    ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
    drag.current = { id, dx: (event.clientX - rect.left) / scale - node.x, dy: (event.clientY - rect.top) / scale - node.y }
    setDragging(id)
    setTouched(true)
  }
  function onPointerMove(event: React.PointerEvent) {
    const current = drag.current
    const rect = frame.current?.getBoundingClientRect()
    if (!current || !rect) return
    setNodes((list) =>
      list.map((node) =>
        node.id === current.id
          ? {
              ...node,
              x: Math.max(0, Math.min(W - node.w, (event.clientX - rect.left) / scale - current.dx)),
              y: Math.max(0, Math.min(H - NODE_H, (event.clientY - rect.top) / scale - current.dy)),
            }
          : node,
      ),
    )
  }
  function onPointerUp() {
    drag.current = null
    setDragging(null)
  }

  const edgePath = (from: NodeDef, to: NodeDef) => {
    const sx = from.x + from.w
    const sy = from.y + NODE_H / 2
    const ex = to.x
    const ey = to.y + NODE_H / 2
    // Connect side to side when the target is to the right; otherwise top to bottom.
    if (ex > sx + 20) {
      const mid = (sx + ex) / 2
      return `M ${sx} ${sy} C ${mid} ${sy}, ${mid} ${ey}, ${ex} ${ey}`
    }
    const bx = from.x + from.w / 2
    const by = from.y + NODE_H
    const tx = to.x + to.w / 2
    const ty = to.y
    const my = (by + ty) / 2
    return `M ${bx} ${by} C ${bx} ${my}, ${tx} ${my}, ${tx} ${ty}`
  }

  return (
    <section id="automation" className="relative overflow-hidden bg-[#F5F8FF] py-16 sm:py-20">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <SectionHeading
          eyebrow="Automation"
          title="Follow-ups that run themselves"
          body="Build a journey by connecting steps, the way you would sketch it on paper. When a form is submitted or a lead reaches a stage, LeadHub sends the right email at the right time and tells your team when a person needs a human."
        />

        <Reveal className="mt-10">
          <div className="rounded-[32px] border border-[#DCE3F5] bg-white p-3 shadow-[0_40px_90px_-50px_rgba(18,18,200,0.55)] sm:p-5">
            <div className="mb-3 flex items-center justify-between px-2">
              <p className="text-sm font-extrabold text-[#243053]">Journey builder</p>
              <p className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold transition-colors ${touched ? "bg-emerald-50 text-emerald-700" : "bg-[#ECF1FF] text-brand"}`}>
                <Hand className="size-3.5" />
                {touched ? "Nice. Move them anywhere." : "Try it: drag any step"}
              </p>
            </div>
            <div ref={frame} className="relative w-full overflow-hidden rounded-2xl border border-[#E5EBFA] bg-[#F8FAFF] bg-[radial-gradient(circle,rgba(18,18,200,0.14)_1px,transparent_1px)] bg-[size:22px_22px]" style={{ height: H * scale, touchAction: dragging ? "none" : "pan-y" }}>
              <div className="absolute left-0 top-0 origin-top-left" style={{ width: W, height: H, transform: `scale(${scale})` }}>
                <svg width={W} height={H} className="pointer-events-none absolute inset-0" aria-hidden>
                  {EDGES.map(([from, to, label]) => {
                    const a = byId.get(from)!
                    const b = byId.get(to)!
                    const d = edgePath(a, b)
                    const id = `edge-${from}-${to}`
                    return (
                      <g key={id}>
                        <path id={id} d={d} fill="none" stroke="#B8C4EE" strokeWidth="2" />
                        <circle r="4.5" fill="#E11D1D">
                          <animateMotion dur="2.8s" repeatCount="indefinite" begin={`${EDGES.findIndex((e) => e[0] === from && e[1] === to) * 0.45}s`}>
                            <mpath href={`#${id}`} />
                          </animateMotion>
                        </circle>
                        {label && (
                          <text x={(a.x + a.w + b.x) / 2 + 2} y={(a.y + b.y) / 2 + NODE_H / 2 - 6} fontSize="11" fontWeight="800" fill="#4B5575">{label}</text>
                        )}
                      </g>
                    )
                  })}
                </svg>
                {nodes.map((node) => {
                  const Icon = node.icon
                  return (
                    <div
                      key={node.id}
                      onPointerDown={(event) => onPointerDown(event, node.id)}
                      onPointerMove={onPointerMove}
                      onPointerUp={onPointerUp}
                      onPointerCancel={onPointerUp}
                      role="group"
                      aria-label={`${node.label}. Drag to move.`}
                      className={`absolute flex cursor-grab select-none items-center gap-3 rounded-2xl border bg-white px-3.5 shadow-[0_14px_30px_-18px_rgba(18,18,200,0.6)] transition-shadow ${dragging === node.id ? "z-10 cursor-grabbing border-brand shadow-[0_24px_48px_-18px_rgba(18,18,200,0.7)]" : "border-[#DCE3F5]"}`}
                      style={{ left: node.x, top: node.y, width: node.w, height: NODE_H, touchAction: "none" }}
                    >
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl text-white" style={{ backgroundColor: node.tone }}><Icon className="size-4" /></span>
                      <span className="min-w-0">
                        <span className="block truncate text-[13px] font-extrabold text-[#0B1020]">{node.label}</span>
                        <span className="block truncate text-[11px] font-medium text-[#6B7390]">{node.hint}</span>
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        </Reveal>

        <ul className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["Drag and connect", "Add steps, wait times and branches without writing anything."],
            ["Design the email", "A visual editor, with desktop and phone previews and a test send before you go live."],
            ["Know who engaged", "See who opened and who clicked, and branch the journey on it."],
            ["Hand off to a person", "When a lead needs a call, a telecaller is told straight away."],
          ].map(([title, text], i) => (
            <Reveal key={title} delay={i * 0.06}>
              <li className="h-full rounded-2xl border border-[#DCE3F5] bg-white p-5">
                <p className="font-bold">{title}</p>
                <p className="mt-1.5 text-sm leading-relaxed text-[#4B5575]">{text}</p>
              </li>
            </Reveal>
          ))}
        </ul>
      </div>
    </section>
  )
}
