import { BaseEdge, getBezierPath, getSmoothStepPath, getStraightPath, type EdgeProps } from 'reactflow'
import { useOntologyStore } from '@/store/ontologyStore'

type PathFn = typeof getBezierPath

const pathFns: Record<string, PathFn> = {
  bezier: getBezierPath,
  smoothstep: getSmoothStepPath,
  straight: getStraightPath,
}

export default function SubclassEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  style = {},
  markerEnd,
}: EdgeProps) {
  const edgeShape = useOntologyStore((s) => s.classEdgeShape) || 'bezier'
  const pathFn = pathFns[edgeShape] || getBezierPath

  const [edgePath] = pathFn({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  })

  return <BaseEdge id={id} path={edgePath} markerEnd={markerEnd} style={style} />
}
