import type { JourneyGraph } from "@/lib/journeys/graph"

export const NODE_WIDTH = 260
export const NODE_HEIGHT = 92
const COLUMN_GAP = 120
const ROW_GAP = 40

/**
 * Left-to-right tidy layout: each node sits one column right of its deepest
 * parent, and branches stack vertically in output order. No dependency needed
 * for graphs this small.
 */
export function autoLayout(graph: JourneyGraph): JourneyGraph {
  const children = new Map<string, string[]>()
  const depth = new Map<string, number>()
  const hasParent = new Set(graph.edges.map((edge) => edge.target))
  const order: Record<string, number> = { default: 0, clicked: 0, yes: 0, timeout: 1, no: 1 }
  const edges = [...graph.edges].sort((a, b) => order[a.sourceHandle] - order[b.sourceHandle])
  for (const edge of edges) children.set(edge.source, [...(children.get(edge.source) ?? []), edge.target])
  const roots = graph.nodes.filter((node) => !hasParent.has(node.id))
  const assign = (id: string, level: number) => {
    if ((depth.get(id) ?? -1) >= level) return
    depth.set(id, level)
    for (const child of children.get(id) ?? []) assign(child, level + 1)
  }
  roots.forEach((root) => assign(root.id, 0))
  const rowsInColumn = new Map<number, number>()
  const row = new Map<string, number>()
  const place = (id: string, parentRow: number | null) => {
    if (row.has(id)) return
    const level = depth.get(id) ?? 0
    const taken = rowsInColumn.get(level) ?? 0
    const r = Math.max(taken, parentRow ?? 0)
    row.set(id, r)
    rowsInColumn.set(level, r + 1)
    for (const child of children.get(id) ?? []) place(child, r)
  }
  roots.forEach((root) => place(root.id, null))
  return {
    ...graph,
    nodes: graph.nodes.map((node) => ({
      ...node,
      position: {
        x: (depth.get(node.id) ?? 0) * (NODE_WIDTH + COLUMN_GAP),
        y: (row.get(node.id) ?? 0) * (NODE_HEIGHT + ROW_GAP),
      },
    })),
  }
}
