import type { FieldAttr, FieldNode, Occurrence, XsdDocument } from './types'

export interface XsdLine {
  text: string
  /** Node whose element this line belongs to (innermost). */
  nodeId: string | null
}

export interface XsdResult {
  lines: XsdLine[]
  /** node id → [first line, last line] (0-based, inclusive) */
  ranges: Map<string, [number, number]>
  text: string
  fileName: string
}

export function escapeXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function occAttrs(occ: Occurrence): string {
  switch (occ) {
    case '0..1':
      return ' minOccurs="0"'
    case '1..1':
      return ''
    case '0..unbounded':
      return ' minOccurs="0" maxOccurs="unbounded"'
    case '1..unbounded':
      return ' maxOccurs="unbounded"'
  }
}

function attrLine(a: FieldAttr): string {
  const value =
    a.mode === 'fixed' ? ` fixed="${escapeXml(a.value)}"` : a.mode === 'default' ? ` default="${escapeXml(a.value)}"` : ''
  return `<xsd:attribute name="${escapeXml(a.name)}" type="xsd:string"${value}/>`
}

export function typeName(doc: XsdDocument): string {
  return `DT_${doc.name || 'UNNAMED'}`
}

export function messageName(doc: XsdDocument): string {
  return `MT_${doc.name || 'UNNAMED'}`
}

export function generateXsd(doc: XsdDocument): XsdResult {
  const lines: XsdLine[] = []
  const ranges = new Map<string, [number, number]>()
  const push = (depth: number, text: string, nodeId: string | null) => {
    lines.push({ text: '  '.repeat(depth) + text, nodeId })
  }
  const annotation = (depth: number, desc: string, nodeId: string) => {
    if (!desc) return
    push(depth, '<xsd:annotation>', nodeId)
    push(depth + 1, `<xsd:documentation>${escapeXml(desc)}</xsd:documentation>`, nodeId)
    push(depth, '</xsd:annotation>', nodeId)
  }

  const element = (node: FieldNode, depth: number) => {
    const start = lines.length
    const name = escapeXml(node.name || 'UNNAMED')
    const occ = occAttrs(node.occ)
    const hasKids = node.children.length > 0
    const hasAttrs = node.attrs.length > 0

    if (!hasKids && !hasAttrs) {
      if (!node.desc) {
        push(depth, `<xsd:element name="${name}" type="xsd:string"${occ}/>`, node.id)
      } else {
        push(depth, `<xsd:element name="${name}" type="xsd:string"${occ}>`, node.id)
        annotation(depth + 1, node.desc, node.id)
        push(depth, '</xsd:element>', node.id)
      }
    } else {
      push(depth, `<xsd:element name="${name}"${occ}>`, node.id)
      annotation(depth + 1, node.desc, node.id)
      push(depth + 1, '<xsd:complexType>', node.id)
      if (hasKids) {
        push(depth + 2, '<xsd:sequence>', node.id)
        node.children.forEach((c) => element(c, depth + 3))
        push(depth + 2, '</xsd:sequence>', node.id)
        node.attrs.forEach((a) => push(depth + 2, attrLine(a), node.id))
      } else {
        push(depth + 2, '<xsd:simpleContent>', node.id)
        push(depth + 3, '<xsd:extension base="xsd:string">', node.id)
        node.attrs.forEach((a) => push(depth + 4, attrLine(a), node.id))
        push(depth + 3, '</xsd:extension>', node.id)
        push(depth + 2, '</xsd:simpleContent>', node.id)
      }
      push(depth + 1, '</xsd:complexType>', node.id)
      push(depth, '</xsd:element>', node.id)
    }
    ranges.set(node.id, [start, lines.length - 1])
  }

  const ns = doc.namespace.trim()
  const root = doc.root
  const dt = escapeXml(typeName(doc))

  push(0, '<?xml version="1.0" encoding="UTF-8"?>', null)
  if (ns) {
    push(0, '<xsd:schema xmlns:xsd="http://www.w3.org/2001/XMLSchema"', null)
    push(2, `xmlns="${escapeXml(ns)}" targetNamespace="${escapeXml(ns)}">`, null)
  } else {
    push(0, '<xsd:schema xmlns:xsd="http://www.w3.org/2001/XMLSchema">', null)
  }
  if (doc.output === 'MT') {
    push(1, `<xsd:element name="${escapeXml(messageName(doc))}" type="${dt}"/>`, root.id)
  }
  const rootStart = lines.length
  push(1, `<xsd:complexType name="${dt}">`, root.id)
  annotation(2, root.desc, root.id)
  push(2, '<xsd:sequence>', root.id)
  root.children.forEach((c) => element(c, 3))
  push(2, '</xsd:sequence>', root.id)
  root.attrs.forEach((a) => push(2, attrLine(a), root.id))
  push(1, '</xsd:complexType>', root.id)
  ranges.set(root.id, [doc.output === 'MT' ? rootStart - 1 : rootStart, lines.length - 1])
  push(0, '</xsd:schema>', null)

  const fileName = `${doc.output === 'MT' ? messageName(doc) : typeName(doc)}.xsd`
  return { lines, ranges, text: lines.map((l) => l.text).join('\n') + '\n', fileName }
}
