import { useState, useRef, useEffect, useCallback } from 'react'

export function useResizablePanel(defaultWidth: number, minWidth = 180, maxWidth = 500) {
  const [width, setWidth] = useState(defaultWidth)
  const [resizing, setResizing] = useState(false)
  const ref = useRef({ startX: 0, startWidth: 0 })

  const handleResizeStart = useCallback((e: React.MouseEvent) => {
    e.preventDefault()
    ref.current = { startX: e.clientX, startWidth: width }
    setResizing(true)
  }, [width])

  useEffect(() => {
    if (!resizing) return
    const onMove = (e: MouseEvent) => setWidth(Math.max(minWidth, Math.min(maxWidth, ref.current.startWidth + (e.clientX - ref.current.startX))))
    const onUp = () => setResizing(false)
    document.addEventListener('mousemove', onMove)
    document.addEventListener('mouseup', onUp)
    return () => { document.removeEventListener('mousemove', onMove); document.removeEventListener('mouseup', onUp) }
  }, [resizing, minWidth, maxWidth])

  return { width, resizing, handleResizeStart }
}