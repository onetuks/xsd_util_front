import { DEFAULT_OCCURRENCE, type FieldNode, type FlatRow, type Occurrence } from './types'

let seq = 0
export function newId(): string {
  seq += 1
  return `n${Date.now().toString(36)}${seq.toString(36)}`
}

export function createNode(name = '', occ: Occurrence = DEFAULT_OCCURRENCE): FieldNode {
  return { id: newId(), name, occ, desc: '', attrs: [], children: [], collapsed: false }
}

/** Deep copy with fresh ids (used when pasting copied structures). */
export function cloneWithNewIds(node: FieldNode): FieldNode {
  return {
    ...node,
    id: newId(),
    attrs: node.attrs.map((a) => ({ ...a })),
    children: node.children.map(cloneWithNewIds),
  }
}

export function deepClone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T
}

/** Visible rows in document order (collapsed subtrees hidden). */
export function flatten(root: FieldNode, includeCollapsed = false): FlatRow[] {
  const out: FlatRow[] = []
  const walk = (node: FieldNode, level: number, parent: FieldNode | null, index: number) => {
    out.push({ node, level, parent, index })
    if (node.collapsed && !includeCollapsed) return
    node.children.forEach((c, i) => walk(c, level + 1, node, i))
  }
  walk(root, 0, null, 0)
  return out
}

export interface Located {
  node: FieldNode
  parent: FieldNode | null
  index: number
  level: number
}

export function buildIndex(root: FieldNode): Map<string, Located> {
  const map = new Map<string, Located>()
  const walk = (node: FieldNode, parent: FieldNode | null, index: number, level: number) => {
    map.set(node.id, { node, parent, index, level })
    node.children.forEach((c, i) => walk(c, node, i, level + 1))
  }
  walk(root, null, 0, 0)
  return map
}

export function isAncestor(ancestor: FieldNode, node: FieldNode): boolean {
  if (ancestor === node) return false
  const stack = [...ancestor.children]
  while (stack.length) {
    const n = stack.pop()!
    if (n === node) return true
    stack.push(...n.children)
  }
  return false
}

/**
 * Reduce a selection to its top-most nodes (a selected node's descendants
 * move with it), in document order. The root is never included.
 */
export function topSelected(root: FieldNode, ids: Iterable<string>): FieldNode[] {
  const sel = new Set(ids)
  const out: FieldNode[] = []
  const walk = (node: FieldNode, covered: boolean) => {
    const picked = !covered && node !== root && sel.has(node.id)
    if (picked) out.push(node)
    node.children.forEach((c) => walk(c, covered || picked))
  }
  walk(root, false)
  return out
}

/** Indent: become the last child of the previous sibling (subtree moves along). */
export function indent(root: FieldNode, ids: Iterable<string>): boolean {
  const nodes = topSelected(root, ids)
  let changed = false
  for (const node of nodes) {
    const loc = buildIndex(root).get(node.id)
    if (!loc || !loc.parent || loc.index === 0) continue
    const prev = loc.parent.children[loc.index - 1]
    loc.parent.children.splice(loc.index, 1)
    prev.children.push(node)
    prev.collapsed = false
    changed = true
  }
  return changed
}

/**
 * Outdent: become the next sibling of the parent (subtree moves along).
 * Siblings below stay with the old parent ("형제 유지").
 */
export function outdent(root: FieldNode, ids: Iterable<string>): boolean {
  const nodes = topSelected(root, ids).reverse()
  let changed = false
  for (const node of nodes) {
    const index = buildIndex(root)
    const loc = index.get(node.id)
    if (!loc || !loc.parent || loc.parent === root) continue
    const parentLoc = index.get(loc.parent.id)
    if (!parentLoc || !parentLoc.parent) continue
    loc.parent.children.splice(loc.index, 1)
    parentLoc.parent.children.splice(parentLoc.index + 1, 0, node)
    changed = true
  }
  return changed
}

/** Move selected nodes one step up/down among their siblings. */
export function move(root: FieldNode, ids: Iterable<string>, dir: -1 | 1): boolean {
  const sel = new Set(ids)
  let nodes = topSelected(root, sel)
  if (dir === 1) nodes = nodes.reverse()
  let changed = false
  for (const node of nodes) {
    const loc = buildIndex(root).get(node.id)
    if (!loc || !loc.parent) continue
    const target = loc.index + dir
    const sibs = loc.parent.children
    if (target < 0 || target >= sibs.length) continue
    if (sel.has(sibs[target].id)) continue
    sibs.splice(loc.index, 1)
    sibs.splice(target, 0, node)
    changed = true
  }
  return changed
}

/** Insert nodes after `anchorId` as siblings, or as children of the root when no anchor. */
export function insertAfter(root: FieldNode, anchorId: string | null, nodes: FieldNode[]): void {
  const loc = anchorId ? buildIndex(root).get(anchorId) : undefined
  if (!loc || !loc.parent) {
    // root or nothing selected → append to root
    root.children.push(...nodes)
    return
  }
  loc.parent.children.splice(loc.index + 1, 0, ...nodes)
}

/** Append nodes as the last children of `parentId`. */
export function insertAsChildren(root: FieldNode, parentId: string | null, nodes: FieldNode[]): void {
  const loc = parentId ? buildIndex(root).get(parentId) : undefined
  const parent = loc ? loc.node : root
  parent.children.push(...nodes)
  parent.collapsed = false
}

export function remove(root: FieldNode, ids: Iterable<string>): FieldNode[] {
  const nodes = topSelected(root, ids)
  for (const node of nodes) {
    const loc = buildIndex(root).get(node.id)
    if (!loc || !loc.parent) continue
    loc.parent.children.splice(loc.index, 1)
  }
  return nodes
}

/** Move nodes to `parent` at `index` (used by drag & drop). */
export function moveTo(root: FieldNode, ids: Iterable<string>, parentId: string, index: number): boolean {
  const nodes = topSelected(root, ids)
  const pIndex = buildIndex(root)
  const parentLoc = pIndex.get(parentId)
  if (!parentLoc) return false
  const parent = parentLoc.node
  // cannot drop into own subtree
  if (nodes.some((n) => n === parent || isAncestor(n, parent))) return false
  // adjust index for nodes removed before it in the same parent
  let target = index
  for (const n of nodes) {
    const loc = pIndex.get(n.id)!
    if (loc.parent === parent && loc.index < index) target -= 1
  }
  for (const n of nodes) {
    const loc = buildIndex(root).get(n.id)!
    loc.parent!.children.splice(loc.index, 1)
  }
  parent.children.splice(Math.max(0, Math.min(target, parent.children.length)), 0, ...nodes)
  parent.collapsed = false
  return true
}

/** Parse pasted text: one field name per line (first cell of each row). */
export function parsePastedNames(text: string): string[] {
  return text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.split('\t')[0].trim())
    .filter((s) => s.length > 0)
}

const XML_NAME = /^[A-Za-z_][A-Za-z0-9_.-]*$/

export interface RowIssue {
  id: string
  message: string
}

/** Empty names, invalid XML names and duplicated sibling names. */
export function validate(root: FieldNode): Map<string, string> {
  const issues = new Map<string, string>()
  const walk = (node: FieldNode) => {
    const seen = new Map<string, FieldNode>()
    for (const c of node.children) {
      if (!c.name) issues.set(c.id, '필드명이 비어 있습니다')
      else if (!XML_NAME.test(c.name)) issues.set(c.id, 'XML 이름으로 쓸 수 없는 문자가 있습니다')
      else if (seen.has(c.name)) {
        issues.set(c.id, '같은 레벨에 같은 이름이 있습니다')
        issues.set(seen.get(c.name)!.id, '같은 레벨에 같은 이름이 있습니다')
      } else seen.set(c.name, c)
      walk(c)
    }
  }
  walk(root)
  return issues
}
