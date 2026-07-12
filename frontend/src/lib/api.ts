const BASE = "http://localhost:8090/api/v1"

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${url}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  })
  if (!res.ok) {
    const msg = await res.text()
    throw new Error(`API ${res.status}: ${msg}`)
  }
  return res.json()
}

// ============================================
// 本体 API
// ============================================

export interface OntologyResponse {
  id: string
  name: string
  version: string
  description: string
  status: string
  icon: string | null
  color: string | null
  definition: Record<string, unknown>
  created_at: string
  updated_at: string
}

export async function fetchOntologies(): Promise<OntologyResponse[]> {
  return request<OntologyResponse[]>("/ontologies")
}

export async function fetchOntology(id: string): Promise<OntologyResponse> {
  return request<OntologyResponse>(`/ontologies/${id}`)
}

export interface CreateOntologyPayload {
  name: string
  version?: string
  description?: string
  status?: string
  icon?: string | null
  color?: string | null
  definition?: Record<string, unknown>
}

export async function createOntology(data: CreateOntologyPayload): Promise<OntologyResponse> {
  return request<OntologyResponse>("/ontologies", {
    method: "POST",
    body: JSON.stringify(data),
  })
}

export async function updateOntology(id: string, data: Partial<OntologyResponse>): Promise<OntologyResponse> {
  return request<OntologyResponse>(`/ontologies/${id}`, {
    method: "PUT",
    body: JSON.stringify(data),
  })
}

export async function deleteOntology(id: string): Promise<void> {
  await fetch(`${BASE}/ontologies/${id}`, { method: "DELETE" })
}

// 导出
export function getExportUrl(ontologyId: string): string {
  return `${BASE}/ontologies/${ontologyId}/export`
}

// 导入
export async function importOntology(file: File): Promise<OntologyResponse> {
  const formData = new FormData()
  formData.append("file", file)
  const res = await fetch(`${BASE}/ontologies/import`, {
    method: "POST",
    body: formData,
  })
  if (!res.ok) {
    const msg = await res.text()
    throw new Error(`导入失败: ${msg}`)
  }
  return res.json()
}

// ============================================
// 实例 API
// ============================================

export interface InstanceResponse {
  id: string
  ontology_id: string
  class_id: string
  name: string
  data: Record<string, unknown>
  created_at: string
  updated_at: string
}

export async function fetchInstances(ontologyId: string): Promise<InstanceResponse[]> {
  return request<InstanceResponse[]>(`/instances/by-ontology/${ontologyId}`)
}

export async function createInstance(
  ontologyId: string,
  data: { class_id: string; name: string; data: Record<string, unknown> }
): Promise<InstanceResponse> {
  return request<InstanceResponse>(`/instances/by-ontology/${ontologyId}`, {
    method: "POST",
    body: JSON.stringify(data),
  })
}

export async function updateInstance(
  id: string,
  data: Partial<{ class_id: string; name: string; data: Record<string, unknown> }>
): Promise<InstanceResponse> {
  return request<InstanceResponse>(`/instances/${id}`, {
    method: "PUT",
    body: JSON.stringify(data),
  })
}

export async function deleteInstance(id: string): Promise<void> {
  await fetch(`${BASE}/instances/${id}`, { method: "DELETE" })
}

// ============================================
// SPARQL 查询 API
// ============================================

export interface SparqlResult {
  type: 'select' | 'ask' | 'unknown'
  variables?: string[]
  results?: Array<Record<string, { type: string; value: string } | null>>
  result?: boolean
}

export async function executeSparql(ontologyId: string, query: string): Promise<SparqlResult> {
  const res = await fetch(`${BASE}/sparql`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ontology_id: ontologyId, query }),
  })
  if (!res.ok) {
    const msg = await res.text()
    throw new Error(msg)
  }
  return res.json()
}

// ============================================
// SPARQL Describe — 获取 URI 详细信息
// ============================================

export interface DescribeResult {
  uri: string
  shortUri: string
  type: string[]
  label: string
  comment: string
  properties: Array<{ property: string; value: string }>
  relations: Array<{ property: string; target: string; targetLabel: string }>
  classes?: Array<{ uri: string; label: string }>
  parents?: Array<{ uri: string; label: string }>
  children?: Array<{ uri: string; label: string }>
  disjoints?: Array<{ uri: string; label: string }>
  instanceCount?: number
  domains?: Array<{ uri: string; label: string }>
  ranges?: Array<{ uri: string; label: string }>
}

export async function describeUri(ontologyId: string, uri: string): Promise<DescribeResult> {
  const res = await fetch(`${BASE}/sparql/describe`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ontology_id: ontologyId, uri }),
  })
  if (!res.ok) {
    const msg = await res.text()
    throw new Error(msg)
  }
  return res.json()
}