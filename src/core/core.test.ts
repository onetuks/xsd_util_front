import { describe, expect, it } from 'vitest'
import { createNode, flatten, indent, move, moveTo, outdent, parsePastedNames, validate } from './tree'
import { generateXsd } from './xsd'
import type { FieldNode, XsdDocument } from './types'

function rootWith(...names: string[]): FieldNode {
  const root = createNode('ROOT', '1..1')
  root.children = names.map((n) => createNode(n))
  return root
}
const names = (root: FieldNode) => flatten(root, true).slice(1).map((r) => `${'.'.repeat(r.level - 1)}${r.node.name}`)
const id = (root: FieldNode, name: string) => flatten(root, true).find((r) => r.node.name === name)!.node.id

describe('tree ops', () => {
  it('indents into previous sibling, keeping subtree', () => {
    const root = rootWith('HEADER', 'A', 'B')
    indent(root, [id(root, 'A'), id(root, 'B')])
    expect(names(root)).toEqual(['HEADER', '.A', '.B'])
  })

  it('outdents keeping lower siblings with the old parent', () => {
    const root = rootWith('HEADER', 'A', 'B', 'C')
    indent(root, [id(root, 'A'), id(root, 'B'), id(root, 'C')])
    outdent(root, [id(root, 'B')])
    expect(names(root)).toEqual(['HEADER', '.A', '.C', 'B'])
  })

  it('outdents multiple in order', () => {
    const root = rootWith('H', 'A', 'B')
    indent(root, [id(root, 'A'), id(root, 'B')])
    outdent(root, [id(root, 'A'), id(root, 'B')])
    expect(names(root)).toEqual(['H', 'A', 'B'])
  })

  it('moves up/down', () => {
    const root = rootWith('A', 'B', 'C')
    move(root, [id(root, 'C')], -1)
    expect(names(root)).toEqual(['A', 'C', 'B'])
    move(root, [id(root, 'A')], 1)
    expect(names(root)).toEqual(['C', 'A', 'B'])
  })

  it('drops into a new parent and refuses own subtree', () => {
    const root = rootWith('H', 'A', 'B')
    indent(root, [id(root, 'A')])
    expect(moveTo(root, [id(root, 'B')], id(root, 'H'), 0)).toBe(true)
    expect(names(root)).toEqual(['H', '.B', '.A'])
    expect(moveTo(root, [id(root, 'H')], id(root, 'A'), 0)).toBe(false)
  })

  it('parses pasted excel column', () => {
    expect(parsePastedNames('MATNR\r\n  QTY \r\n\r\nUNIT\tx\r\n')).toEqual(['MATNR', 'QTY', 'UNIT'])
  })

  it('validates names', () => {
    const root = rootWith('A', 'A', '1BAD', '')
    expect(validate(root).size).toBe(4)
  })
})

describe('xsd', () => {
  it('generates MT with attributes and annotations', () => {
    const root = rootWith('ITEM')
    const item = root.children[0]
    item.occ = '0..unbounded'
    const matnr = createNode('MATNR')
    matnr.desc = '자재 <번호>'
    matnr.attrs = [{ name: 'hasQuot', value: 'No', mode: 'fixed' }]
    item.children = [matnr, createNode('QTY', '1..1')]
    const doc: XsdDocument = { name: 'ORDER_IF', namespace: 'urn:example:order', output: 'MT', root }
    const { text, fileName, ranges } = generateXsd(doc)
    expect(fileName).toBe('MT_ORDER_IF.xsd')
    expect(text).toContain('<xsd:element name="MT_ORDER_IF" type="DT_ORDER_IF"/>')
    expect(text).toContain('<xsd:element name="ITEM" minOccurs="0" maxOccurs="unbounded">')
    expect(text).toContain('<xsd:attribute name="hasQuot" type="xsd:string" fixed="No"/>')
    expect(text).toContain('<xsd:documentation>자재 &lt;번호&gt;</xsd:documentation>')
    expect(text).toContain('<xsd:element name="QTY" type="xsd:string"/>')
    expect(ranges.get(matnr.id)![1]).toBeGreaterThan(ranges.get(matnr.id)![0])
    console.log(text)
  })

  it('generates DT without root element', () => {
    const doc: XsdDocument = { name: 'X', namespace: '', output: 'DT', root: rootWith('A') }
    const { text } = generateXsd(doc)
    expect(text).not.toContain('MT_X')
    expect(text).toContain('<xsd:complexType name="DT_X">')
  })
})
