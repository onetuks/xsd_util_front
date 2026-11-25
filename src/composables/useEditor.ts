import { computed, reactive, ref, watch } from 'vue'
import {
  buildIndex,
  cloneWithNewIds,
  createNode,
  deepClone,
  flatten,
  indent,
  insertAfter,
  insertAsChildren,
  move,
  moveTo,
  outdent,
  parsePastedNames,
  remove,
  topSelected,
  validate,
} from '../core/tree'
import { generateXsd } from '../core/xsd'
import { api, ApiError, type DocumentContent, type DocumentDetail } from '../api/client'
import type { CommandId } from '../core/keymap'
import { DEFAULT_OCCURRENCE, OCCURRENCES } from '../core/types'
import type { AttrMode, FieldAttr, FieldNode, Occurrence, XsdDocument } from '../core/types'

export type Col = 'name' | 'occ' | 'desc' | 'attrs'
export const COLS: Col[] = ['name', 'occ', 'desc', 'attrs']

const STORAGE_KEY = 'xsd-util:doc:v1'
const SERVER_KEY = 'xsd-util:server:v1'
const CLIP_MIME = 'application/x-xsd-util+json'
const HISTORY_LIMIT = 200

function emptyDoc(): XsdDocument {
  return {
    name: '',
    namespace: '',
    output: 'MT',
    root: { id: 'root', name: '', occ: '1..1', desc: '', attrs: [], children: [], collapsed: false },
  }
}

function loadDoc(): XsdDocument {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as XsdDocument
      if (parsed && parsed.root && Array.isArray(parsed.root.children)) return parsed
    }
  } catch {
    /* ignore broken storage */
  }
  return emptyDoc()
}

// ---------------------------------------------------------------- state
const doc = reactive<XsdDocument>(loadDoc())
const selection = reactive(new Set<string>())
const anchorId = ref<string | null>(null)
const focusId = ref<string | null>(null)
const focusCol = ref<Col>('name')
const editing = ref<{ id: string; col: Col; initial?: string } | null>(null)
const undoStack: string[] = []
const redoStack: string[] = []
const historyVersion = ref(0)
const searchQuery = ref('')
const toast = ref<{ text: string; key: number } | null>(null)
const savedAt = ref<Date | null>(null)
const gridFocused = ref(false)

// UI overlays
const contextMenu = ref<{ x: number; y: number } | null>(null)
const jdbcPanelOpen = ref(false)
const occMenuOpen = ref(false)
const helpOpen = ref(false)

// server-side document this editor is bound to (null = not saved to server yet)
interface ServerRef {
  id: number
  lockVersion: number
  latestVersionNo: number
  /** JSON of the content last saved/loaded, to detect unsaved changes */
  savedJson: string
  savedAt: string
}
function loadServerRef(): ServerRef | null {
  try {
    const raw = localStorage.getItem(SERVER_KEY)
    return raw ? (JSON.parse(raw) as ServerRef) : null
  } catch {
    return null
  }
}
const server = ref<ServerRef | null>(loadServerRef())
const serverBusy = ref(false)
const drawer = ref<null | 'documents' | 'versions'>(null)
const importOpen = ref(false)
watch(server, (v) => {
  try {
    if (v) localStorage.setItem(SERVER_KEY, JSON.stringify(v))
    else localStorage.removeItem(SERVER_KEY)
  } catch {
    /* ignore */
  }
})

let memoryClipboard: { text: string; nodes: FieldNode[] } | null = null
let pasteAsChild = false

// ---------------------------------------------------------------- derived
const rows = computed(() => flatten(doc.root))
const xsd = computed(() => generateXsd(doc))
const issues = computed(() => validate(doc.root))
const fieldCount = computed(() => flatten(doc.root, true).length - 1)
const isEmpty = computed(() => doc.root.children.length === 0)
const isDirty = computed(() => (server.value ? contentJson() !== server.value.savedJson : !isEmpty.value))
const searchHits = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  if (!q) return new Set<string>()
  const hits = new Set<string>()
  for (const r of flatten(doc.root, true)) {
    if (r.node.name.toLowerCase().includes(q) || r.node.desc.toLowerCase().includes(q)) hits.add(r.node.id)
  }
  return hits
})

// ---------------------------------------------------------------- persistence
let saveTimer: number | undefined
watch(
  doc,
  () => {
    window.clearTimeout(saveTimer)
    saveTimer = window.setTimeout(persist, 400)
  },
  { deep: true },
)

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(doc))
    savedAt.value = new Date()
  } catch {
    showToast('브라우저 저장 공간에 저장하지 못했습니다')
  }
}

function showToast(text: string) {
  toast.value = { text, key: Date.now() }
}

// ---------------------------------------------------------------- history
function snapshot(): string {
  return JSON.stringify(doc)
}

function restore(json: string) {
  const d = JSON.parse(json) as XsdDocument
  doc.name = d.name
  doc.namespace = d.namespace
  doc.output = d.output
  doc.root = d.root
  const ids = buildIndex(doc.root)
  for (const id of [...selection]) if (!ids.has(id)) selection.delete(id)
  if (focusId.value && !ids.has(focusId.value)) focusId.value = null
  editing.value = null
}

/** Run a mutation; records undo history only when something changed. */
function mutate(fn: () => void | boolean): boolean {
  const before = snapshot()
  const result = fn()
  const after = snapshot()
  if (result === false || before === after) return false
  undoStack.push(before)
  if (undoStack.length > HISTORY_LIMIT) undoStack.shift()
  redoStack.length = 0
  historyVersion.value++
  return true
}

function undo() {
  const prev = undoStack.pop()
  if (!prev) return
  redoStack.push(snapshot())
  restore(prev)
  historyVersion.value++
}

function redo() {
  const next = redoStack.pop()
  if (!next) return
  undoStack.push(snapshot())
  restore(next)
  historyVersion.value++
}

const canUndo = computed(() => (historyVersion.value, undoStack.length > 0))
const canRedo = computed(() => (historyVersion.value, redoStack.length > 0))

// ---------------------------------------------------------------- selection
function select(id: string, opts: { range?: boolean; toggle?: boolean } = {}) {
  if (opts.range && anchorId.value) {
    const list = rows.value.map((r) => r.node.id)
    const a = list.indexOf(anchorId.value)
    const b = list.indexOf(id)
    if (a >= 0 && b >= 0) {
      selection.clear()
      for (let i = Math.min(a, b); i <= Math.max(a, b); i++) selection.add(list[i])
    }
  } else if (opts.toggle) {
    if (selection.has(id) && selection.size > 1) selection.delete(id)
    else selection.add(id)
    anchorId.value = id
  } else {
    selection.clear()
    selection.add(id)
    anchorId.value = id
  }
  focusId.value = id
}

function selectOnly(ids: string[]) {
  selection.clear()
  ids.forEach((id) => selection.add(id))
  if (ids.length) {
    focusId.value = ids[ids.length - 1]
    anchorId.value = ids[0]
  }
}

function selectAll() {
  const ids = rows.value.filter((r) => r.level > 0).map((r) => r.node.id)
  selectOnly(ids)
}

function moveFocus(delta: number, extend = false) {
  const list = rows.value
  if (!list.length) return
  const cur = list.findIndex((r) => r.node.id === focusId.value)
  const next = Math.max(0, Math.min(list.length - 1, (cur < 0 ? 0 : cur) + delta))
  const id = list[next].node.id
  if (extend) {
    if (!anchorId.value) anchorId.value = focusId.value ?? id
    select(id, { range: true })
  } else select(id)
}

function moveCol(delta: number) {
  const i = COLS.indexOf(focusCol.value)
  focusCol.value = COLS[Math.max(0, Math.min(COLS.length - 1, i + delta))]
}

/** Selected ids, or the focused row when nothing is selected. */
function targetIds(): string[] {
  if (selection.size) return [...selection]
  return focusId.value ? [focusId.value] : []
}

// ---------------------------------------------------------------- editing
function startEdit(col: Col = focusCol.value, initial?: string) {
  const id = focusId.value
  if (!id) return
  if (id === doc.root.id && (col === 'name' || col === 'occ')) {
    showToast('루트 이름은 상단의 이름 입력란에서 바꿉니다')
    return
  }
  if (col === 'attrs') {
    jdbcPanelOpen.value = true
    return
  }
  focusCol.value = col
  editing.value = { id, col, initial }
}

function commitEdit(value: string) {
  const e = editing.value
  if (!e) return
  editing.value = null
  const node = buildIndex(doc.root).get(e.id)?.node
  if (!node) return
  mutate(() => {
    if (e.col === 'name') node.name = value.trim()
    else if (e.col === 'desc') node.desc = value
    else if (e.col === 'occ') node.occ = value as Occurrence
  })
}

function cancelEdit() {
  editing.value = null
}

// ---------------------------------------------------------------- commands
function addSibling() {
  const node = createNode()
  mutate(() => {
    const focus = focusId.value
    const tops = topSelected(doc.root, targetIds())
    const anchor = tops.length ? tops[tops.length - 1].id : focus
    if (!anchor || anchor === doc.root.id) insertAsChildren(doc.root, null, [node])
    else insertAfter(doc.root, anchor, [node])
  })
  select(node.id)
  startEdit('name')
}

function addChild() {
  const node = createNode()
  mutate(() => insertAsChildren(doc.root, focusId.value ?? doc.root.id, [node]))
  select(node.id)
  startEdit('name')
}

function deleteSelected() {
  const tops = topSelected(doc.root, targetIds())
  if (!tops.length) return
  const withKids = tops.some((n) => n.children.length > 0)
  if (withKids && !window.confirm('하위 구조가 있는 필드가 포함되어 있습니다. 하위 필드까지 모두 삭제할까요?')) return
  const list = rows.value
  const firstIdx = list.findIndex((r) => r.node.id === tops[0].id)
  mutate(() => {
    remove(doc.root, tops.map((n) => n.id))
  })
  const after = rows.value
  const next = after[Math.min(Math.max(firstIdx - 1, 0), after.length - 1)]
  selection.clear()
  if (next) select(next.node.id)
}

function setCollapsed(collapsed: boolean, ids = targetIds()) {
  mutate(() => {
    const index = buildIndex(doc.root)
    for (const id of ids) {
      const n = index.get(id)?.node
      if (n && n.children.length) n.collapsed = collapsed
    }
  })
}

function setAllCollapsed(collapsed: boolean) {
  mutate(() => {
    for (const r of flatten(doc.root, true)) if (r.level > 0 && r.node.children.length) r.node.collapsed = collapsed
  })
}

function toggleCollapsed(id: string) {
  const n = buildIndex(doc.root).get(id)?.node
  if (n && n.children.length) mutate(() => void (n.collapsed = !n.collapsed))
}

function setOccurrence(occ: Occurrence) {
  mutate(() => {
    const index = buildIndex(doc.root)
    for (const id of targetIds()) {
      if (id === doc.root.id) continue
      const n = index.get(id)?.node
      if (n) n.occ = occ
    }
  })
  occMenuOpen.value = false
}

function applyAttrs(attrs: FieldAttr[]) {
  const ids = targetIds().filter((id) => id !== doc.root.id)
  let count = 0
  mutate(() => {
    const index = buildIndex(doc.root)
    for (const id of ids) {
      const n = index.get(id)?.node
      if (!n) continue
      count++
      for (const a of attrs) {
        const existing = n.attrs.find((x) => x.name === a.name)
        if (existing) Object.assign(existing, a)
        else n.attrs.push({ ...a })
      }
    }
  })
  showToast(`${count}개 필드에 속성을 적용했습니다`)
}

function removeAttr(nodeId: string, attrName: string) {
  mutate(() => {
    const n = buildIndex(doc.root).get(nodeId)?.node
    if (n) n.attrs = n.attrs.filter((a) => a.name !== attrName)
  })
}

function dropAt(ids: string[], parentId: string, index: number) {
  return mutate(() => moveTo(doc.root, ids, parentId, index))
}

// ---------------------------------------------------------------- clipboard
function onCopy(e: ClipboardEvent, cut = false) {
  if (editing.value) return
  let nodes = topSelected(doc.root, targetIds())
  if (!nodes.length && selection.has(doc.root.id)) nodes = doc.root.children
  if (!nodes.length) return
  e.preventDefault()
  const data = deepClone(nodes)
  const lines: string[] = []
  const walk = (n: FieldNode) => {
    lines.push(n.name)
    n.children.forEach(walk)
  }
  data.forEach(walk)
  const text = lines.join('\r\n')
  e.clipboardData?.setData('text/plain', text)
  e.clipboardData?.setData(CLIP_MIME, JSON.stringify({ v: 1, nodes: data }))
  memoryClipboard = { text, nodes: data }
  if (cut) {
    mutate(() => void remove(doc.root, nodes.map((n) => n.id)))
    showToast(`${nodes.length}개 구조를 잘라냈습니다`)
  } else showToast(`${nodes.length}개 구조를 복사했습니다`)
}

function onPaste(e: ClipboardEvent) {
  if (editing.value) return
  const dt = e.clipboardData
  if (!dt) return
  e.preventDefault()
  let nodes: FieldNode[] = []
  const custom = dt.getData(CLIP_MIME)
  const text = dt.getData('text/plain')
  if (custom) {
    try {
      nodes = (JSON.parse(custom) as { nodes: FieldNode[] }).nodes.map(cloneWithNewIds)
    } catch {
      nodes = []
    }
  } else if (memoryClipboard && text === memoryClipboard.text) {
    nodes = memoryClipboard.nodes.map(cloneWithNewIds)
  } else {
    nodes = parsePastedNames(text).map((name) => createNode(name))
  }
  const asChild = pasteAsChild
  pasteAsChild = false
  if (!nodes.length) return
  insertNodes(nodes, asChild)
}

function insertNodes(nodes: FieldNode[], asChild: boolean) {
  mutate(() => {
    const focus = focusId.value
    if (asChild) insertAsChildren(doc.root, focus ?? doc.root.id, nodes)
    else {
      const tops = topSelected(doc.root, targetIds())
      const anchor = tops.length ? tops[tops.length - 1].id : null
      insertAfter(doc.root, anchor, nodes)
    }
  })
  selectOnly(nodes.map((n) => n.id))
  showToast(`${flattenCount(nodes)}개 필드를 붙여넣었습니다`)
}

function flattenCount(nodes: FieldNode[]): number {
  return nodes.reduce((s, n) => s + 1 + flattenCount(n.children), 0)
}

function markPasteAsChild() {
  pasteAsChild = true
  window.setTimeout(() => (pasteAsChild = false), 500)
}

// ---------------------------------------------------------------- dispatcher
function run(id: CommandId): boolean {
  switch (id) {
    case 'indent':
      return mutate(() => indent(doc.root, targetIds()))
    case 'outdent':
      return mutate(() => outdent(doc.root, targetIds()))
    case 'moveUp':
      return mutate(() => move(doc.root, targetIds(), -1))
    case 'moveDown':
      return mutate(() => move(doc.root, targetIds(), 1))
    case 'addSibling':
      addSibling()
      return true
    case 'addChild':
      addChild()
      return true
    case 'delete':
      deleteSelected()
      return true
    case 'collapse':
      setCollapsed(true)
      return true
    case 'expand':
      setCollapsed(false)
      return true
    case 'undo':
      undo()
      return true
    case 'redo':
      redo()
      return true
    case 'save':
      void saveToServer()
      return true
    case 'help':
      helpOpen.value = true
      return true
    case 'selectAll':
      selectAll()
      return true
    case 'selectRow':
      if (focusId.value) select(focusId.value, { toggle: !selection.has(focusId.value) })
      return true
    case 'copy':
    case 'cut':
    case 'paste':
    case 'pasteChild':
      clipboardViaButton(id)
      return true
    default:
      return false
  }
}

/** Toolbar / menu clipboard actions (no native event available). */
async function clipboardViaButton(id: 'copy' | 'cut' | 'paste' | 'pasteChild') {
  if (id === 'copy' || id === 'cut') {
    const ok = document.execCommand(id)
    if (!ok) showToast('브라우저가 복사를 막았습니다. Ctrl+C를 사용해 주세요')
    return
  }
  try {
    const text = await navigator.clipboard.readText()
    let nodes: FieldNode[]
    if (memoryClipboard && text === memoryClipboard.text) nodes = memoryClipboard.nodes.map(cloneWithNewIds)
    else nodes = parsePastedNames(text).map((name) => createNode(name))
    if (nodes.length) insertNodes(nodes, id === 'pasteChild')
  } catch {
    showToast('클립보드 읽기 권한이 없습니다. Ctrl+V를 사용해 주세요')
  }
}

function newDocument() {
  if (!window.confirm('현재 구조를 비우고 새로 시작할까요? (실행 취소로 되돌릴 수 있습니다)')) return
  mutate(() => {
    const e = emptyDoc()
    doc.name = e.name
    doc.namespace = e.namespace
    doc.root = e.root
  })
  server.value = null
  selection.clear()
  focusId.value = null
}

// ---------------------------------------------------------------- server
/** Content sent to the server: UI-only state (collapsed) stripped. */
function serverContent(): DocumentContent {
  const strip = (n: FieldNode): FieldNode => ({ ...n, collapsed: false, children: n.children.map(strip) })
  return { name: doc.name, namespace: doc.namespace, output: doc.output, root: strip(deepClone(doc.root)) }
}

function contentJson(): string {
  return JSON.stringify(serverContent())
}

function bindServer(d: DocumentDetail, savedJson: string) {
  server.value = {
    id: d.id,
    lockVersion: d.lockVersion,
    latestVersionNo: d.latestVersionNo,
    savedJson,
    savedAt: d.updatedAt,
  }
}

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}

async function saveToServer(message?: string) {
  persist()
  if (!doc.name.trim()) {
    showToast('이름을 먼저 입력해 주세요 (이 브라우저에는 저장했습니다)')
    return
  }
  if (serverBusy.value) return
  serverBusy.value = true
  const content = serverContent()
  try {
    const d = server.value
      ? await api.updateDocument(server.value.id, content, server.value.lockVersion, message)
      : await api.createDocument(content, message)
    bindServer(d, JSON.stringify(content))
    showToast(`서버에 저장했습니다 · v${d.latestVersionNo}`)
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) {
      server.value = null
      showToast('서버에서 삭제된 문서입니다. 다시 저장하면 새 문서로 만듭니다')
    } else if (e instanceof ApiError && e.offline) {
      showToast('서버에 연결하지 못해 이 브라우저에만 저장했습니다')
    } else showToast(errorText(e))
  } finally {
    serverBusy.value = false
  }
}

/** Replace the editor content (history is reset). */
function loadContent(content: DocumentContent, ref: ServerRef | null) {
  editing.value = null
  doc.name = content.name
  doc.namespace = content.namespace
  doc.output = content.output
  doc.root = content.root
  server.value = ref
  undoStack.length = 0
  redoStack.length = 0
  historyVersion.value++
  selection.clear()
  focusId.value = null
  const first = doc.root.children[0]
  if (first) select(first.id)
}

function confirmDiscard(): boolean {
  return !isDirty.value || window.confirm('저장하지 않은 변경이 있습니다. 버리고 계속할까요?')
}

async function openDocument(id: number) {
  if (server.value?.id !== id && !confirmDiscard()) return
  try {
    const d = await api.getDocument(id)
    const content: DocumentContent = { name: d.name, namespace: d.namespace, output: d.output, root: d.root }
    loadContent(content, null)
    bindServer(d, contentJson())
    drawer.value = null
    showToast(`${d.name} 문서를 열었습니다 · v${d.latestVersionNo}`)
  } catch (e) {
    showToast(errorText(e))
  }
}

async function deleteDocument(id: number, name: string): Promise<boolean> {
  if (!window.confirm(`'${name}' 문서와 모든 버전을 서버에서 삭제할까요? 되돌릴 수 없습니다.`)) return false
  try {
    await api.deleteDocument(id)
    if (server.value?.id === id) server.value = null
    showToast('문서를 삭제했습니다')
    return true
  } catch (e) {
    showToast(errorText(e))
    return false
  }
}

/** Load an old version into the editor (saving creates a new version on top). */
async function restoreVersion(versionNo: number) {
  const s = server.value
  if (!s || !confirmDiscard()) return
  try {
    const v = await api.getVersion(s.id, versionNo)
    loadContent(v.content, s)
    drawer.value = null
    showToast(`v${versionNo} 내용을 불러왔습니다. 저장하면 새 버전이 됩니다`)
  } catch (e) {
    showToast(errorText(e))
  }
}

/** Fill in anything the server left out so the editor can rely on the shape. */
function normalizeNode(n: Partial<FieldNode>, seen: Set<string>, isRoot = false): FieldNode {
  const occ = OCCURRENCES.includes(n.occ as Occurrence) ? (n.occ as Occurrence) : DEFAULT_OCCURRENCE
  let id = isRoot ? 'root' : n.id
  if (!id || seen.has(id)) id = createNode().id // missing or duplicate id → new one
  seen.add(id)
  return {
    id,
    name: n.name ?? '',
    occ: isRoot ? '1..1' : occ,
    desc: n.desc ?? '',
    attrs: (n.attrs ?? []).map((a) => ({ name: a.name, value: a.value ?? '', mode: a.mode ?? 'declare' })),
    children: (n.children ?? []).map((c) => normalizeNode(c, seen)),
    collapsed: false,
  }
}

export function normalizeContent(c: DocumentContent): DocumentContent {
  return {
    name: c.name ?? '',
    namespace: c.namespace ?? '',
    output: c.output === 'DT' ? 'DT' : 'MT',
    root: normalizeNode(c.root ?? {}, new Set<string>(), true),
  }
}

/** Load an imported (converted) XSD into the editor as a new, unsaved document. */
function loadImported(content: DocumentContent): boolean {
  if (!confirmDiscard()) return false
  loadContent(normalizeContent(content), null)
  showToast(`XSD를 가져왔습니다 · ${flatten(doc.root, true).length - 1}개 필드`)
  return true
}

async function saveSelectionAsSnippet() {
  const tops = topSelected(doc.root, targetIds())
  if (!tops.length) {
    showToast('스니펫으로 저장할 필드를 먼저 선택하세요')
    return
  }
  const title = window.prompt('스니펫 이름', tops[0].name)?.trim()
  if (!title) return
  try {
    await api.createSnippet(title, deepClone(tops).map((n) => ({ ...n, collapsed: false })))
    showToast(`스니펫을 저장했습니다: ${title}`)
  } catch (e) {
    showToast(errorText(e))
  }
}

async function insertSnippet(id: number) {
  try {
    const s = await api.getSnippet(id)
    insertNodes(s.nodes.map(cloneWithNewIds), false)
  } catch (e) {
    showToast(errorText(e))
  }
}

function setDocField<K extends 'name' | 'namespace' | 'output'>(key: K, value: XsdDocument[K]) {
  mutate(() => void (doc[key] = value))
}

export type { AttrMode }

export function useEditor() {
  return {
    doc,
    rows,
    xsd,
    issues,
    fieldCount,
    isEmpty,
    selection,
    focusId,
    focusCol,
    editing,
    searchQuery,
    searchHits,
    toast,
    savedAt,
    gridFocused,
    contextMenu,
    jdbcPanelOpen,
    occMenuOpen,
    helpOpen,
    canUndo,
    canRedo,
    server,
    serverBusy,
    isDirty,
    drawer,
    saveToServer,
    openDocument,
    deleteDocument,
    restoreVersion,
    importOpen,
    loadImported,
    saveSelectionAsSnippet,
    insertSnippet,
    select,
    selectOnly,
    moveFocus,
    moveCol,
    startEdit,
    commitEdit,
    cancelEdit,
    run,
    setOccurrence,
    applyAttrs,
    removeAttr,
    toggleCollapsed,
    setAllCollapsed,
    dropAt,
    onCopy,
    onPaste,
    markPasteAsChild,
    newDocument,
    setDocField,
    showToast,
    targetIds,
  }
}
