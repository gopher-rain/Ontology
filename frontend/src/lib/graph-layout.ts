import dagre from 'dagre'
import {
  forceSimulation,
  forceLink,
  forceManyBody,
  forceCenter,
  forceCollide,
} from 'd3-force'
import type { Node, Edge } from 'reactflow'

const NODE_WIDTH = 120
const NODE_HEIGHT = 50

export function getLayeredLayout(nodes: Node[], edges: Edge[]): Node[] {
  const dagreGraph = new dagre.graphlib.Graph()
  dagreGraph.setDefaultEdgeLabel(() => ({}))
  dagreGraph.setGraph({ rankdir: 'TB', nodesep: 80, ranksep: 100 })

  nodes.forEach((node) => {
    dagreGraph.setNode(node.id, { width: NODE_WIDTH, height: NODE_HEIGHT })
  })

  edges.forEach((edge) => {
    dagreGraph.setEdge(edge.source, edge.target)
  })

  dagre.layout(dagreGraph)

  return nodes.map((node) => {
    const nodeWithPosition = dagreGraph.node(node.id)
    return {
      ...node,
      position: {
        x: nodeWithPosition.x - NODE_WIDTH / 2,
        y: nodeWithPosition.y - NODE_HEIGHT / 2,
      },
    }
  })
}

export function getForceDirectedLayout(nodes: Node[], edges: Edge[]): Node[] {
  // 计算每个节点的拓扑深度（无入边的节点为 0，逐层递增）
  const depthMap = new Map<string, number>()
  const inDegree = new Map<string, number>()
  const adjacency = new Map<string, string[]>()

  nodes.forEach((n) => {
    inDegree.set(n.id, 0)
    adjacency.set(n.id, [])
  })

  edges.forEach((e) => {
    const targets = adjacency.get(e.source)
    if (targets) targets.push(e.target)
    inDegree.set(e.target, (inDegree.get(e.target) || 0) + 1)
  })

  // BFS 拓扑排序计算深度
  const queue: string[] = []
  nodes.forEach((n) => {
    if (inDegree.get(n.id) === 0) {
      depthMap.set(n.id, 0)
      queue.push(n.id)
    }
  })

  while (queue.length > 0) {
    const current = queue.shift()!
    const currentDepth = depthMap.get(current) || 0
    const children = adjacency.get(current) || []
    children.forEach((child) => {
      const newDepth = currentDepth + 1
      if (newDepth > (depthMap.get(child) || 0)) {
        depthMap.set(child, newDepth)
      }
      const deg = (inDegree.get(child) || 1) - 1
      inDegree.set(child, deg)
      if (deg === 0) queue.push(child)
    })
  }

  // 处理孤立节点
  nodes.forEach((n) => {
    if (!depthMap.has(n.id)) depthMap.set(n.id, 0)
  })

  const maxDepth = Math.max(...depthMap.values(), 1)

  // 按深度分组，同层内横向排列
  const depthGroups = new Map<number, any[]>()
  nodes.forEach((n) => {
    const d = depthMap.get(n.id) || 0
    if (!depthGroups.has(d)) depthGroups.set(d, [])
    depthGroups.get(d)!.push(n)
  })

  const DX = 200
  const DY = 200

  const simulationNodes = nodes.map((n) => {
    const d = depthMap.get(n.id) || 0
    const group = depthGroups.get(d)!
    const idx = group.indexOf(n)
    const groupWidth = (group.length - 1) * DX
    const x = idx * DX - groupWidth / 2
    const y = (d - maxDepth / 2) * DY
    return { ...n, x, y }
  })

  const simulationLinks = edges.map((e) => ({
    source: e.source,
    target: e.target,
  }))

  const simulation = forceSimulation(simulationNodes as any)
    .force(
      'link',
      forceLink(simulationLinks as any)
        .id((d: any) => d.id)
        .distance(180)
        .strength(0.5)
    )
    .force('charge', forceManyBody().strength(-600).distanceMax(600))
    .force('center', forceCenter(0, 0).strength(0.03))
    .force('collision', forceCollide().radius(90).strength(1))
    // 按拓扑深度施加 Y 轴力，使边大致从上到下
    .force(
      'y',
      (() => {
        const nodesByDepth = new Map<number, any[]>()
        simulationNodes.forEach((n) => {
          const d = depthMap.get(n.id) || 0
          if (!nodesByDepth.has(d)) nodesByDepth.set(d, [])
          nodesByDepth.get(d)!.push(n)
        })
        return (alpha: number) => {
          nodesByDepth.forEach((group, depth) => {
            const targetY = (depth - maxDepth / 2) * DY
            group.forEach((n: any) => {
              n.vy += (targetY - n.y) * alpha * 0.2
            })
          })
        }
      })()
    )
    .stop()

  for (let i = 0; i < 800; i++) {
    simulation.tick()
  }

  return simulationNodes.map((node) => ({
    ...node,
    position: { x: node.x - NODE_WIDTH / 2, y: node.y - NODE_HEIGHT / 2 },
  }))
}
