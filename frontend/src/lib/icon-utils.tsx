import * as LucideIcons from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { renderToString } from 'react-dom/server'

const iconCache = new Map<string, string>()

function getIconComponent(name: string): LucideIcon | undefined {
  return (LucideIcons as Record<string, LucideIcon>)[name]
}

export function getIconDataUri(iconName: string, color: string = '#ffffff'): string {
  const cacheKey = `${iconName}-${color}`
  if (iconCache.has(cacheKey)) {
    return iconCache.get(cacheKey)!
  }

  const IconComponent = getIconComponent(iconName)
  if (!IconComponent) {
    return ''
  }

  const iconElement = <IconComponent size={24} strokeWidth={1.5} color={color} />
  const svgString = renderToString(iconElement)
  const encoded = encodeURIComponent(svgString)
  const dataUri = `data:image/svg+xml;charset=utf-8,${encoded}`

  iconCache.set(cacheKey, dataUri)
  return dataUri
}

export function getIconComponentByName(name: string): LucideIcon | undefined {
  return getIconComponent(name)
}
