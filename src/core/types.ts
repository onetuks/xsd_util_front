/** Occurrence of an element (minOccurs..maxOccurs). */
export type Occurrence = '0..1' | '1..1' | '0..unbounded' | '1..unbounded'

export const OCCURRENCES: Occurrence[] = ['0..1', '1..1', '0..unbounded', '1..unbounded']

/** Default occurrence for newly created fields. */
export const DEFAULT_OCCURRENCE: Occurrence = '0..1'

/** How an attribute value is written to the XSD. */
export type AttrMode = 'declare' | 'fixed' | 'default'

export interface FieldAttr {
  name: string
  value: string
  mode: AttrMode
}

export interface FieldNode {
  id: string
  name: string
  occ: Occurrence
  desc: string
  attrs: FieldAttr[]
  children: FieldNode[]
  collapsed: boolean
}

export type OutputKind = 'DT' | 'MT'

export interface XsdDocument {
  /** Root type / element name used as-is (e.g. DT_ORDER_IF, MT_ORDER_IF, ORDER_IF) */
  name: string
  namespace: string
  output: OutputKind
  /** Root node = the data type itself. Its children are the level-1 fields. */
  root: FieldNode
}

/** One visible row of the tree grid. */
export interface FlatRow {
  node: FieldNode
  level: number
  parent: FieldNode | null
  index: number
}
