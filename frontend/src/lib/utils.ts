import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"
import { useTheme } from 'next-themes'
import { useCallback } from 'react'
import {
  SendHorizontal,
  Code2,
  Factory,
  Layers,
  Search,
  BookOpen,
  Video,
  Globe,
  type LucideIcon,
} from 'lucide-react'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

// 本体图标映射：ontology.icon → LucideIcon
const ontologyIconMap: Record<string, LucideIcon> = {
  'send-horizontal': SendHorizontal,
  'code': Code2,
  'factory': Factory,
  'layers': Layers,
  'search': Search,
  'book-open': BookOpen,
  'video': Video,
  'globe': Globe,
}

export function getOntologyIcon(iconName?: string): LucideIcon {
  if (iconName && ontologyIconMap[iconName]) {
    return ontologyIconMap[iconName]
  }
  return SendHorizontal
}

// 双主题配色方案：亮色(600级) ↔ 暗色(400级)，同索引一一对应
export const THEME_COLORS = [
  { light: '#dc2626', dark: '#f87171' }, // 红
  { light: '#ea580c', dark: '#fb923c' }, // 橙
  { light: '#ca8a04', dark: '#facc15' }, // 黄
  { light: '#65a30d', dark: '#a3e635' }, // 黄绿
  { light: '#16a34a', dark: '#4ade80' }, // 绿
  { light: '#0d9488', dark: '#2dd4bf' }, // 青绿
  { light: '#0891b2', dark: '#22d3ee' }, // 青
  { light: '#2563eb', dark: '#60a5fa' }, // 蓝
  { light: '#7c3aed', dark: '#a78bfa' }, // 紫
  { light: '#c026d3', dark: '#e879f9' }, // 品红
  { light: '#db2777', dark: '#f472b6' }, // 粉
  { light: '#78716c', dark: '#d6d3d1' }, // 暖灰
]

// 根据当前主题解析颜色：亮色主题用 light，暗色主题用 dark
export function resolveThemeColor(color: string, theme: string | undefined): string {
  const pair = THEME_COLORS.find(
    (c) => c.light === color || c.dark === color
  )
  if (!pair) return color // 自定义颜色不转换
  return theme === 'dark' ? pair.dark : pair.light
}

// 便捷 hook：返回当前主题下的颜色
export function useThemeColor() {
  const { theme } = useTheme()
  return useCallback(
    (color: string) => resolveThemeColor(color, theme),
    [theme]
  )
}