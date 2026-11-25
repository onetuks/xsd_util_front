import type { FieldNode, OutputKind } from '../core/types'

/** Error with HTTP status. status 0 = server unreachable. */
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
  get notImplemented() {
    return this.status === 501
  }
  get offline() {
    return this.status === 0
  }
}

async function request<T>(method: string, url: string, body?: unknown, contentType = 'application/json'): Promise<T> {
  let res: Response
  try {
    const isForm = body instanceof FormData
    res = await fetch(url, {
      method,
      // FormData: the browser sets multipart/form-data with its boundary
      headers: body === undefined || isForm ? undefined : { 'Content-Type': contentType },
      body:
        body === undefined ? undefined : isForm || typeof body === 'string' ? (body as BodyInit) : JSON.stringify(body),
    })
  } catch {
    throw new ApiError(0, '서버에 연결하지 못했습니다')
  }
  if (!res.ok) {
    let detail = `요청이 실패했습니다 (${res.status})`
    try {
      const p = (await res.json()) as { detail?: string; title?: string }
      detail = p.detail || p.title || detail
    } catch {
      /* not json (e.g. proxy error page) */
    }
    // Vite proxy answers 500/502/504 when the backend is down
    if ([502, 503, 504].includes(res.status)) throw new ApiError(0, '서버에 연결하지 못했습니다')
    throw new ApiError(res.status, detail)
  }
  if (res.status === 204) return undefined as T
  return (await res.json()) as T
}

// ------------------------------------------------------------ types
export interface DocumentContent {
  name: string
  namespace: string
  output: OutputKind
  root: FieldNode
}

export interface DocumentSummary {
  id: number
  name: string
  namespace: string
  output: OutputKind
  fieldCount: number
  latestVersionNo: number
  updatedAt: string
}

export interface DocumentDetail extends DocumentContent {
  id: number
  fieldCount: number
  latestVersionNo: number
  lockVersion: number
  createdAt: string
  updatedAt: string
}

export interface VersionSummary {
  versionNo: number
  message: string | null
  fieldCount: number
  createdAt: string
}

export interface VersionDetail {
  versionNo: number
  message: string | null
  createdAt: string
  content: DocumentContent
}

export type ChangeType =
  | 'ADDED'
  | 'REMOVED'
  | 'MOVED'
  | 'RENAMED'
  | 'OCCURRENCE_CHANGED'
  | 'DESCRIPTION_CHANGED'
  | 'ATTRIBUTES_CHANGED'

export interface Change {
  type: ChangeType
  nodeId: string
  path: string
  before: string | null
  after: string | null
}

export interface DiffResult {
  changes: Change[]
  counts: Partial<Record<ChangeType, number>>
  summary: string
}

export interface SnippetSummary {
  id: number
  title: string
  description: string | null
  fieldCount: number
  updatedAt: string
}

export interface SnippetDetail extends SnippetSummary {
  nodes: FieldNode[]
}

export interface AttrPresetDto {
  id: number
  name: string
  value: string
  description: string | null
  sortOrder: number
}

// ------------------------------------------------------------ endpoints
export const api = {
  listDocuments: () => request<DocumentSummary[]>('GET', '/api/documents'),
  getDocument: (id: number) => request<DocumentDetail>('GET', `/api/documents/${id}`),
  createDocument: (c: DocumentContent, message?: string) =>
    request<DocumentDetail>('POST', '/api/documents', { ...c, message }),
  updateDocument: (id: number, c: DocumentContent, lockVersion: number, message?: string) =>
    request<DocumentDetail>('PUT', `/api/documents/${id}`, { ...c, lockVersion, message }),
  deleteDocument: (id: number) => request<void>('DELETE', `/api/documents/${id}`),
  listVersions: (id: number) => request<VersionSummary[]>('GET', `/api/documents/${id}/versions`),
  getVersion: (id: number, no: number) => request<VersionDetail>('GET', `/api/documents/${id}/versions/${no}`),
  diff: (id: number, from: number, to: number) =>
    request<DiffResult>('GET', `/api/documents/${id}/diff?from=${from}&to=${to}`),

  importXsd: (xsd: string) => request<DocumentContent>('POST', '/api/import/xsd', xsd, 'text/plain;charset=UTF-8'),
  importXsdFile: (file: File) => {
    const form = new FormData()
    form.append('file', file)
    return request<DocumentContent>('POST', '/api/import/xsd/file', form)
  },

  listSnippets: () => request<SnippetSummary[]>('GET', '/api/snippets'),
  getSnippet: (id: number) => request<SnippetDetail>('GET', `/api/snippets/${id}`),
  createSnippet: (title: string, nodes: FieldNode[], description?: string) =>
    request<SnippetDetail>('POST', '/api/snippets', { title, description, nodes }),
  deleteSnippet: (id: number) => request<void>('DELETE', `/api/snippets/${id}`),

  listPresets: () => request<AttrPresetDto[]>('GET', '/api/attr-presets'),
}
