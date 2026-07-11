import type { Node, Edge } from 'reactflow'
import dagre from 'dagre'
import { forceSimulation, forceLink, forceManyBody, forceX, forceY, forceCollide } from 'd3-force'

export interface LayoutEngineOptions {
  nodeWidth: number
  nodeHeight: number
  spacing: number
  rankdir?: 'TB' | 'LR'
}

export function computeLayeredLayout(
  nodes: Node[],
  edges: Edge[],
  options: LayoutEngineOptions,
): Record<string, { x: number; y: number }> {
  const g = new dagre.graphlib.Graph()
  g.setGraph({ rankdir: 'TB', ranksep: options.spacing * 1.6, nodesep: options.spacing * 1.2 })
  g.setDefaultEdgeLabel(() => ({}))
  nodes.forEach((n) => g.setNode(n.id, { width: options.nodeWidth, height: options.nodeHeight }))
  edges.forEach((e) => g.setEdge(e.source, e.target))
  dagre.layout(g)

  const pos: Record<string, { x: number; y: number }> = {}
  nodes.forEach((n) => {
    const node = g.node(n.id)
    if (node) pos[n.id] = { x: node.x - options.nodeWidth / 2, y: node.y - options.nodeHeight / 2 }
  })
  return pos
}

export function computeForceLayout(
  nodes: Node[],
  edges: Edge[],
  options: LayoutEngineOptions,
): Record<string, { x: number; y: number }> {
  const simNodes = nodes.map((n) => ({
    id: n.id,
    x: 400 + (Math.random() - 0.5) * 50,
    y: 300 + (Math.random() - 0.5) * 50,
  }))
  const simLinks = edges.map((e) => ({ source: e.source, target: e.target }))
  forceSimulation(simNodes)
    .force('link', forceLink(simLinks).id((d: any) => d.id).distance(options.spacing * 2))
    .force('charge', forceManyBody().strength(-options.spacing * 4))
    .force('x', forceX(400).strength(0.05))
    .force('y', forceY(300).strength(0.05))
    .force('collide', forceCollide(options.nodeWidth / 2 + options.spacing / 5))
    .stop()
    .tick(500)

  const pos: Record<string, { x: number; y: number }> = {}
  simNodes.forEach((n) => {
    pos[n.id] = { x: n.x, y: n.y }
  })
  return pos
}