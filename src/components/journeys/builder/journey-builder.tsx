"use client"

import * as React from "react"
import { newId } from "@/lib/client-id"
import "@xyflow/react/dist/style.css"
import {
  Background, BackgroundVariant, Controls, MarkerType, MiniMap, ReactFlow, ReactFlowProvider,
  applyEdgeChanges, applyNodeChanges, useReactFlow,
  type Connection, type Edge, type EdgeChange, type NodeChange,
} from "@xyflow/react"
import { toast } from "sonner"
import { useSetupPrompt } from "@/components/setup/setup-prompt"
import type { SetupRedirect } from "@/lib/setup-rules"
import { AlertTriangle, CheckCircle2, Loader2, Pause, Play, Rocket, Save, UploadCloud, UserPlus, Wand2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { navigationStore } from "@/lib/navigation-store"
import { useRouter } from "next/navigation"
import { saveJourneyGraph } from "@/actions/journeys"
import { pauseJourney, publishJourneyChanges, resumeJourney } from "@/actions/journey-launch"
import {
  MAX_NODES, defaultConfig, nodeTypeDef, validateJourneyGraph, wouldCreateCycle,
  type GraphIssue, type JourneyGraph, type OutputHandle,
} from "@/lib/journeys/graph"
import { NODE_HEIGHT, NODE_WIDTH, autoLayout } from "@/lib/journeys/layout"
import { JourneyNodeCard, type JourneyFlowNode } from "@/components/journeys/builder/journey-node"
import { JourneyEdge } from "@/components/journeys/builder/journey-edge"
import { DRAG_MIME, NodePalette } from "@/components/journeys/builder/node-palette"
import { NodeConfigPanel } from "@/components/journeys/builder/node-config-panel"
import { EmailStepSheet, type JourneySender, type ManageableSender } from "@/components/journeys/builder/email-step-sheet"
import { LaunchSheet } from "@/components/journeys/builder/launch-sheet"
import { LookupsProvider, type BuilderLookups } from "@/components/journeys/builder/lookups"
import Link from "next/link"
import { getJourneyLiveStats } from "@/actions/journey-monitor"
import type { JourneyStatsSnapshot } from "@/lib/journeys/stats-types"

const nodeTypes = { journey: JourneyNodeCard }
const edgeTypes = { journey: JourneyEdge }
const EDGE_LABEL: Record<OutputHandle, string | undefined> = { default: undefined, clicked: "Clicked", timeout: "No click", yes: "Yes", no: "No" }
const uid = (prefix: string) => `${prefix}_${newId().replace(/-/g, "").slice(0, 12)}`

function toFlowNodes(graph: JourneyGraph): JourneyFlowNode[] {
  return graph.nodes.map((node) => ({ id: node.id, type: "journey", position: node.position, data: { nodeType: node.type, config: node.config, issues: [] } }))
}
function toFlowEdges(graph: JourneyGraph): Edge[] {
  return graph.edges.map((edge) => makeEdge(edge.id, edge.source, edge.target, edge.sourceHandle))
}
function makeEdge(id: string, source: string, target: string, handle: OutputHandle): Edge {
  return { id, type: "journey", source, target, sourceHandle: handle, label: EDGE_LABEL[handle], markerEnd: { type: MarkerType.ArrowClosed, color: "#525252" },
    style: { stroke: "#525252", strokeWidth: 1.5 }, labelStyle: { fontSize: 10, fontWeight: 600 }, labelBgPadding: [6, 3], labelBgBorderRadius: 6 }
}
function toGraph(nodes: JourneyFlowNode[], edges: Edge[]): JourneyGraph {
  return {
    nodes: nodes.map((node) => ({ id: node.id, type: node.data.nodeType, position: { x: Math.round(node.position.x), y: Math.round(node.position.y) }, config: node.data.config })),
    edges: edges.map((edge) => ({ id: edge.id, source: edge.source, target: edge.target, sourceHandle: (edge.sourceHandle ?? "default") as OutputHandle })),
  }
}

export type BuilderLaunchProps = {
  status: "DRAFT" | "ACTIVE" | "PAUSED"
  sources: { id: string; name: string }[]
  smtpReady: boolean
  cronReady: boolean
  /** What is not set up yet, as the page to send people to; null when ready. Checked when a step that needs it is added. */
  gates?: { email: SetupRedirect | null; whatsapp: SetupRedirect | null; pipeline: SetupRedirect | null }
}

function Builder({ journeyId, initialGraph, senders, allSenders, launch, initialStats, lookups }: { journeyId: string; initialGraph: JourneyGraph; senders: JourneySender[]; allSenders: ManageableSender[]; launch: BuilderLaunchProps; initialStats: JourneyStatsSnapshot | null; lookups: BuilderLookups }) {
  const router = useRouter()
  const { prompt, dialog: setupDialog } = useSetupPrompt()
  const [launchMode, setLaunchMode] = React.useState<"launch" | "add" | null>(null)
  const [busy, startBusy] = React.useTransition()
  const [stats, setStats] = React.useState<JourneyStatsSnapshot | null>(initialStats)
  // Live counts: refresh while the page is visible. Stops quietly if a request fails.
  React.useEffect(() => {
    if (launch.status === "DRAFT") { setStats(null); return }
    let stopped = false
    const tick = async () => {
      if (document.visibilityState !== "visible") return
      try { const next = await getJourneyLiveStats(journeyId); if (!stopped && next) setStats(next) } catch { stopped = true }
    }
    void tick()
    const timer = window.setInterval(tick, 15_000)
    return () => { stopped = true; window.clearInterval(timer) }
  }, [journeyId, launch.status])
  const [nodes, setNodes] = React.useState<JourneyFlowNode[]>(() => toFlowNodes(initialGraph))
  const [edges, setEdges] = React.useState<Edge[]>(() => toFlowEdges(initialGraph))
  const [selectedId, setSelectedId] = React.useState<string | null>(null)
  const [emailEditId, setEmailEditId] = React.useState<string | null>(null)
  const [saving, setSaving] = React.useState(false)
  const [saveFailure, setSaveFailure] = React.useState<string | null>(null)
  const [leaveTo, setLeaveTo] = React.useState<string | null>(null)
  const savedRef = React.useRef(JSON.stringify(initialGraph))
  const [savedKey, setSavedKey] = React.useState(savedRef.current)
  const wrapper = React.useRef<HTMLDivElement>(null)
  const { screenToFlowPosition, fitView } = useReactFlow()

  const graph = React.useMemo(() => toGraph(nodes, edges), [nodes, edges])
  const graphKey = React.useMemo(() => JSON.stringify(graph), [graph])
  const dirty = graphKey !== savedKey
  const issues: GraphIssue[] = React.useMemo(() => {
    const result = validateJourneyGraph(graph)
    return result.issues
  }, [graph])
  const issueMap = React.useMemo(() => {
    const map = new Map<string, string[]>()
    for (const issue of issues) if (issue.nodeId) map.set(issue.nodeId, [...(map.get(issue.nodeId) ?? []), issue.message])
    return map
  }, [issues])
  const displayNodes = React.useMemo(() => nodes.map((node) => ({ ...node, data: { ...node.data, issues: issueMap.get(node.id) ?? [], stats: stats?.nodes[node.id] } })), [nodes, issueMap, stats])
  const selectedNode = displayNodes.find((node) => node.id === selectedId)
  const emailNode = nodes.find((node) => node.id === emailEditId && node.data.nodeType === "action.email")

  function run(action: (id: string) => Promise<{ ok: boolean; message?: string }>, success: string) {
    startBusy(async () => {
      const result = await action(journeyId)
      if (result.ok) { toast.success(success); router.refresh() } else toast.error(result.message ?? "Something went wrong")
    })
  }
  function publish() {
    startBusy(async () => {
      const result = await publishJourneyChanges(journeyId)
      if (result.ok) toast.success(`Published version ${result.data?.version}. New leads follow it; leads already inside keep their path.`)
      else if (result.setup) prompt(result.setup)
      else toast.error(result.message ?? "Could not publish")
    })
  }
  const triggerNode = nodes.find((node) => nodeTypeDef(node.data.nodeType)?.category === "trigger")
  const automatic = !!triggerNode && triggerNode.data.nodeType !== "trigger.leads"
  const startsOnForm = triggerNode?.data.nodeType === "trigger.form"
  const emailSubjects = nodes.filter((node) => node.data.nodeType === "action.email").map((node) => String(node.data.config.subject ?? ""))

  const onNodesChange = React.useCallback((changes: NodeChange<JourneyFlowNode>[]) => {
    setNodes((current) => applyNodeChanges(changes, current))
    if (changes.some((change) => change.type === "remove")) setSelectedId((id) => (id && changes.some((change) => change.type === "remove" && change.id === id) ? null : id))
  }, [])
  const onEdgesChange = React.useCallback((changes: EdgeChange[]) => setEdges((current) => applyEdgeChanges(changes, current)), [])

  const isValidConnection = React.useCallback((connection: Connection | Edge) => {
    if (!connection.source || !connection.target) return false
    const target = nodes.find((node) => node.id === connection.target)
    if (!target || nodeTypeDef(target.data.nodeType)?.category === "trigger") return false
    return !wouldCreateCycle(graph, connection.source, connection.target)
  }, [nodes, graph])

  const onConnect = React.useCallback((connection: Connection) => {
    const handle = (connection.sourceHandle ?? "default") as OutputHandle
    // One connection per output: connecting again replaces the old one.
    setEdges((current) => [...current.filter((edge) => !(edge.source === connection.source && (edge.sourceHandle ?? "default") === handle)), makeEdge(uid("e"), connection.source, connection.target, handle)])
  }, [])

  const addNode = React.useCallback((type: string, position?: { x: number; y: number }) => {
    const def = nodeTypeDef(type)
    if (!def || def.comingSoon) return
    if (nodes.length >= MAX_NODES) { toast.error(`A journey can have up to ${MAX_NODES} steps`); return }
    const gate = type === "action.email" ? launch.gates?.email : type === "action.whatsapp" ? launch.gates?.whatsapp : type === "trigger.stage" ? launch.gates?.pipeline : null
    if (gate) { prompt(gate); return }
    if (def.category === "trigger" && nodes.some((node) => nodeTypeDef(node.data.nodeType)?.category === "trigger")) { toast.error("A journey can have only one trigger"); return }
    const id = uid("n")
    const parent = nodes.find((node) => node.id === selectedId)
    const parentDef = parent && nodeTypeDef(parent.data.nodeType)
    // Click-to-add chains the new step onto the selected step's first free output.
    const freeHandle = parent && parentDef ? parentDef.outputs.find((out) => !edges.some((edge) => edge.source === parent.id && (edge.sourceHandle ?? "default") === out)) : undefined
    let at = position
    if (!at) {
      if (parent && freeHandle && def.category !== "trigger") {
        at = { x: parent.position.x + NODE_WIDTH + 120, y: parent.position.y + (freeHandle === "timeout" || freeHandle === "no" ? NODE_HEIGHT + 60 : 0) }
      } else {
        const rect = wrapper.current?.getBoundingClientRect()
        const center = screenToFlowPosition({ x: (rect?.left ?? 0) + (rect?.width ?? 600) / 2, y: (rect?.top ?? 0) + (rect?.height ?? 400) / 2 })
        at = { x: center.x - NODE_WIDTH / 2 + (nodes.length % 5) * 24, y: center.y - NODE_HEIGHT / 2 + (nodes.length % 5) * 24 }
      }
    }
    // In a journey that starts from a form, a new email step is a thank-you by default.
    const config = type === "action.email" && nodes.some((node) => node.data.nodeType === "trigger.form") ? { ...defaultConfig(type), purpose: "response" } : defaultConfig(type)
    setNodes((current) => [...current.map((node) => ({ ...node, selected: false })), { id, type: "journey", position: at, selected: true, data: { nodeType: type, config, issues: [] } }])
    if (parent && freeHandle && !position && def.category !== "trigger" && !wouldCreateCycle(graph, parent.id, id)) setEdges((current) => [...current, makeEdge(uid("e"), parent.id, id, freeHandle)])
    setSelectedId(id)
  }, [nodes, edges, graph, selectedId, screenToFlowPosition, launch.gates, prompt])

  const onDrop = React.useCallback((event: React.DragEvent) => {
    event.preventDefault()
    const type = event.dataTransfer.getData(DRAG_MIME)
    if (!type) return
    const point = screenToFlowPosition({ x: event.clientX, y: event.clientY })
    addNode(type, { x: point.x - NODE_WIDTH / 2, y: point.y - NODE_HEIGHT / 2 })
  }, [addNode, screenToFlowPosition])

  const updateConfig = React.useCallback((id: string, config: Record<string, unknown>) => {
    setNodes((current) => current.map((node) => (node.id === id ? { ...node, data: { ...node.data, config } } : node)))
  }, [])
  const deleteNode = React.useCallback((id: string) => {
    setNodes((current) => current.filter((node) => node.id !== id))
    setEdges((current) => current.filter((edge) => edge.source !== id && edge.target !== id))
    setSelectedId(null)
  }, [])

  const tidy = React.useCallback(() => {
    const laid = autoLayout(graph)
    setNodes((current) => current.map((node) => ({ ...node, position: laid.nodes.find((item) => item.id === node.id)?.position ?? node.position })))
    window.setTimeout(() => fitView({ padding: 0.2, maxZoom: 1, duration: 300 }), 60)
  }, [graph, fitView])

  const autoFailures = React.useRef(0)
  // A failed manual save always tells you. An automatic one retries quietly and only speaks up after a few misses.
  const failSave = React.useCallback((message: string, auto: boolean) => {
    if (!auto) { setSaveFailure(message); return false }
    autoFailures.current += 1
    setAutoFailed(true)
    if (autoFailures.current === 3) setSaveFailure(message)
    return false
  }, [])
  const [autoFailed, setAutoFailed] = React.useState(false)
  const save = React.useCallback(async (auto = false): Promise<boolean> => {
    if (saving) return false
    setSaving(true)
    try {
      // A request that never answers must not leave the button on "Saving…" for ever.
      const result = await Promise.race([
        saveJourneyGraph(journeyId, graph),
        new Promise<never>((_, reject) => window.setTimeout(() => reject(new Error("timeout")), 30_000)),
      ])
      if (!result.ok || !result.data) {
        const message = result.ok ? "The journey could not be saved. Please try again." : (result.message ?? "The journey could not be saved. Please try again.")
        return failSave(message, auto)
      }
      autoFailures.current = 0
      setAutoFailed(false)
      // The server rebuilds links and verifies the sender; adopt its answer for email steps.
      const serverGraph = result.data.graph
      const merged = nodes.map((node) => {
        const server = serverGraph.nodes.find((item) => item.id === node.id)
        return node.data.nodeType === "action.email" && server ? { ...node, data: { ...node.data, config: { ...node.data.config, senderId: server.config.senderId, mainLink: server.config.mainLink, links: server.config.links } } } : node
      })
      const mergedKey = JSON.stringify(toGraph(merged, edges))
      setNodes(merged)
      savedRef.current = mergedKey; setSavedKey(mergedKey)
      // Anything the server flagged that the editor did not already show.
      const warnings = result.data.issues.filter((issue) => !issues.some((local) => local.nodeId === issue.nodeId && local.message === issue.message))
      // Automatic saves stay quiet; the toolbar already shows what still needs fixing.
      if (!auto) { if (warnings.length) toast.warning(warnings[0].message); else toast.success("Journey saved") }
      return true
    } catch {
      return failSave("We could not reach the server, so your changes were not saved. Your work is still on this page. Check your connection and try again. If the app was just updated, you may need to reload the page, but reloading will lose what you have not saved.", auto)
    } finally {
      setSaving(false)
    }
  }, [saving, graph, journeyId, nodes, edges, issues, failSave])

  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") { event.preventDefault(); void save() } }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [save])
  React.useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault() }
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [dirty])
  // Clicking any link inside the app while edits are unsaved asks first, instead of silently throwing them away.
  React.useEffect(() => {
    if (!dirty) return
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      const anchor = (event.target instanceof Element ? event.target.closest("a[href]") : null) as HTMLAnchorElement | null
      if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return
      const next = new URL(anchor.href, window.location.href)
      if (next.origin !== window.location.origin) return
      if (next.pathname === window.location.pathname && next.search === window.location.search) return
      event.preventDefault()
      event.stopPropagation()
      setLeaveTo(next.pathname + next.search)
    }
    window.addEventListener("click", onClick, true)
    return () => window.removeEventListener("click", onClick, true)
  }, [dirty])
  // Saves by itself a moment after you stop editing, so nobody has to remember to press Save.
  React.useEffect(() => {
    if (!dirty || saving || saveFailure || leaveTo) return
    const delay = Math.min(30_000, 2_500 * 2 ** autoFailures.current)
    const timer = window.setTimeout(() => { void save(true) }, delay)
    return () => window.clearTimeout(timer)
  }, [dirty, saving, saveFailure, leaveTo, save, graph])
  const leaveNow = (href: string) => { setLeaveTo(null); navigationStore.set(href); router.push(href) }

  return <LookupsProvider value={lookups}>{setupDialog}<div className="overflow-hidden rounded-2xl border border-[#DCE3F5] bg-white shadow-2xs">
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DCE3F5] bg-[#F8FAFF] px-3 py-2">
      <div className="flex items-center gap-2 text-xs text-neutral-500">
        {saving ? <><Loader2 className="size-3.5 animate-spin" />Saving…</> : dirty ? <span className="font-medium text-amber-700">{autoFailed ? "Not saved yet. Trying again…" : "Unsaved changes. Saving automatically…"}</span> : <span className="inline-flex items-center gap-1"><CheckCircle2 className="size-3.5 text-emerald-600" />All changes saved</span>}
      </div>
      <div className="flex items-center gap-2">
        <Popover><PopoverTrigger asChild><Button type="button" variant="outline" size="sm" className="h-8 rounded-lg text-xs" disabled={!issues.length}>{issues.length ? <><AlertTriangle className="mr-1.5 size-3.5 text-amber-600" />{issues.length} to fix</> : <><CheckCircle2 className="mr-1.5 size-3.5 text-emerald-600" />No issues</>}</Button></PopoverTrigger>
          <PopoverContent align="end" className="w-80 p-2"><ul className="max-h-64 space-y-1 overflow-y-auto">{issues.map((issue, index) => <li key={index}><button type="button" onClick={() => issue.nodeId && setSelectedId(issue.nodeId)} className="w-full rounded-lg px-2 py-1.5 text-left text-xs text-neutral-700 hover:bg-[#ECF1FF]">{issue.nodeId && <span className="font-semibold">{nodeTypeDef(nodes.find((n) => n.id === issue.nodeId)?.data.nodeType ?? "")?.label}: </span>}{issue.message}</button></li>)}</ul></PopoverContent></Popover>
        <Button type="button" variant="outline" size="sm" className="h-8 rounded-lg text-xs" onClick={tidy} disabled={!nodes.length}><Wand2 className="mr-1.5 size-3.5" />Auto-arrange</Button>
        <Button type="button" variant="outline" size="sm" className="h-8 rounded-lg text-xs" onClick={() => { void save() }} disabled={saving || !dirty}><Save className="mr-1.5 size-3.5" />Save</Button>
        {launch.status === "DRAFT" && <Button type="button" size="sm" className="h-8 rounded-lg bg-brand text-xs text-white hover:bg-brand-700" disabled={dirty || issues.length > 0 || busy} onClick={() => setLaunchMode("launch")} title={dirty ? "Save your changes first" : issues.length ? "Fix the issues first" : undefined}><Rocket className="mr-1.5 size-3.5" />Launch</Button>}
        {launch.status !== "DRAFT" && <>
          <Button type="button" variant="outline" size="sm" className="h-8 rounded-lg text-xs" disabled={busy} onClick={() => setLaunchMode("add")}><UserPlus className="mr-1.5 size-3.5" />Add leads</Button>
          <Button type="button" variant="outline" size="sm" className="h-8 rounded-lg text-xs" disabled={busy || dirty || issues.length > 0} onClick={publish} title={dirty ? "Save your changes first" : "Use your saved edits for leads added from now on"}><UploadCloud className="mr-1.5 size-3.5" />Publish changes</Button>
          {launch.status === "ACTIVE"
            ? <Button type="button" size="sm" className="h-8 rounded-lg bg-amber-600 text-xs text-white hover:bg-amber-700" disabled={busy} onClick={() => run(pauseJourney, "Journey paused")}><Pause className="mr-1.5 size-3.5" />Pause</Button>
            : <Button type="button" size="sm" className="h-8 rounded-lg bg-brand text-xs text-white hover:bg-brand-700" disabled={busy} onClick={() => run(resumeJourney, "Journey resumed")}><Play className="mr-1.5 size-3.5" />Resume</Button>}
        </>}
      </div>
    </div>
    {stats && <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-b border-[#DDE5F7] bg-[#F8FAFF] px-3 py-2 text-xs text-neutral-600"><span><strong className="text-foreground">{stats.totals.all}</strong> leads</span><span><strong className="text-foreground">{(stats.totals.ACTIVE ?? 0) + (stats.totals.WAITING ?? 0)}</strong> in progress</span><span><strong className="text-foreground">{stats.totals.COMPLETED ?? 0}</strong> completed</span><span><strong className="text-foreground">{stats.emails.sent}</strong> emails sent</span><span><strong className="text-foreground">{stats.emails.clicked}</strong> clicked</span>{(stats.totals.FAILED ?? 0) > 0 && <span className="font-semibold text-red-700">{stats.totals.FAILED} failed</span>}<Link href={`/dashboard/journeys/${journeyId}/activity`} className="ml-auto font-semibold text-foreground underline underline-offset-2">Open activity →</Link></div>}
    {launch.status !== "DRAFT" && <p className="border-b border-[#DDE5F7] bg-amber-50 px-3 py-2 text-xs text-amber-900">This journey is {launch.status === "ACTIVE" ? "live" : "paused"}. Edits are saved as a draft: leads already inside keep following the version they started on. Press “Publish changes” to use your edits for leads you add from now on.</p>}
    <div className="relative flex h-[calc(100vh-15rem)] min-h-[520px]">
      <NodePalette onAdd={addNode} />
      <div ref={wrapper} className="relative min-w-0 flex-1" onDragOver={(event) => { event.preventDefault(); event.dataTransfer.dropEffect = "move" }} onDrop={onDrop}>
        <ReactFlow<JourneyFlowNode, Edge>
          nodes={displayNodes} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes}
          onNodesChange={onNodesChange} onEdgesChange={onEdgesChange} onConnect={onConnect} isValidConnection={isValidConnection}
          onNodeClick={(_, node) => setSelectedId(node.id)} onPaneClick={() => setSelectedId(null)}
          fitView fitViewOptions={{ padding: 0.15, maxZoom: 1 }} minZoom={0.3} maxZoom={1.5}
          snapToGrid snapGrid={[16, 16]} deleteKeyCode={["Backspace", "Delete"]} connectionRadius={32}
        >
          <Background variant={BackgroundVariant.Dots} gap={20} size={1.5} color="#C7D1EE" />
          <Controls showInteractive={false} />
          <MiniMap pannable zoomable className="!hidden md:!block" />
        </ReactFlow>
        {!nodes.length && <div className="pointer-events-none absolute inset-0 flex items-center justify-center"><div className="max-w-xs rounded-2xl border border-dashed border-[#C7D1EE] bg-white/90 p-6 text-center"><p className="text-sm font-bold text-foreground">Start by adding a trigger</p><p className="mt-1 text-xs text-neutral-500">Drag “Start with selected leads” from the left onto the canvas, then add emails, waits and branches.</p></div></div>}
      </div>
      <NodeConfigPanel node={selectedNode} senders={senders} onChange={updateConfig} onDelete={deleteNode} onEditEmail={setEmailEditId} onClose={() => setSelectedId(null)} />
    </div>
    {launchMode && <LaunchSheet open mode={launchMode} automatic={automatic} journeyId={journeyId} sources={launch.sources} emails={emailSubjects} smtpReady={launch.smtpReady} cronReady={launch.cronReady} onOpenChange={(open) => { if (!open) setLaunchMode(null) }} onDone={() => { setLaunchMode(null); router.refresh() }} />}
    <AlertDialog open={!!saveFailure} onOpenChange={(open) => { if (!open) setSaveFailure(null) }}>
      <AlertDialogContent className="data-[size=default]:max-w-md data-[size=default]:sm:max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle>Your changes were not saved</AlertDialogTitle>
          <AlertDialogDescription>{saveFailure}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Close</AlertDialogCancel>
          <AlertDialogAction onClick={() => { void save() }}>Try again</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    <AlertDialog open={!!leaveTo} onOpenChange={(open) => { if (!open) setLeaveTo(null) }}>
      <AlertDialogContent className="data-[size=default]:max-w-lg data-[size=default]:sm:max-w-lg">
        <AlertDialogHeader>
          <AlertDialogTitle>Leave without saving?</AlertDialogTitle>
          <AlertDialogDescription>You have changes that are not saved yet. If you leave now, they will be lost.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="sm:flex-wrap">
          <AlertDialogCancel>Stay and keep editing</AlertDialogCancel>
          <Button type="button" variant="outline" onClick={() => leaveTo && leaveNow(leaveTo)}>Leave without saving</Button>
          <AlertDialogAction onClick={(event) => { event.preventDefault(); void save().then((ok) => { if (ok && leaveTo) leaveNow(leaveTo) }) }}>{saving ? "Saving…" : "Save and leave"}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    {emailNode && <EmailStepSheet onSave={() => { void save() }} saving={saving} unsaved={dirty} open onOpenChange={(open) => { if (!open) setEmailEditId(null) }} journeyId={journeyId} config={emailNode.data.config} senders={senders} allSenders={allSenders} startsOnForm={startsOnForm} onChange={(config) => updateConfig(emailNode.id, config)} />}
  </div></LookupsProvider>
}

export function JourneyBuilder(props: { journeyId: string; initialGraph: JourneyGraph; senders: JourneySender[]; allSenders: ManageableSender[]; launch: BuilderLaunchProps; initialStats: JourneyStatsSnapshot | null; lookups: BuilderLookups }) {
  return <ReactFlowProvider><Builder {...props} /></ReactFlowProvider>
}
