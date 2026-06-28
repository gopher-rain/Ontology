import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"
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