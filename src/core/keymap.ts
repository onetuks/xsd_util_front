/**
 * Single source of truth for shortcuts.
 * Key handling, toolbar tooltips, the context menu and the help modal all read from here.
 */

export type CommandId =
  | 'indent'
  | 'outdent'
  | 'moveUp'
  | 'moveDown'
  | 'addSibling'
  | 'addChild'
  | 'delete'
  | 'collapse'
  | 'expand'
  | 'copy'
  | 'cut'
  | 'paste'
  | 'pasteChild'
  | 'undo'
  | 'redo'
  | 'save'
  | 'search'
  | 'help'
  | 'selectAll'
  | 'selectRow'
  // display-only (handled by the grid's navigation logic)
  | 'navMove'
  | 'editStart'
  | 'editEnd'
  | 'dropdown'
  | 'leaveGrid'
  | 'rangeSelect'
  | 'toggleSelect'

export type Group = '구조 조작' | '이동 · 편집' | '선택' | '클립보드 · 기타'

export interface KeyCombo {
  key: string
  mod?: boolean
  shift?: boolean
  alt?: boolean
  /** match regardless of shift (e.g. "?") */
  anyShift?: boolean
  macOnly?: boolean
  winOnly?: boolean
}

export interface Command {
  id: CommandId
  label: string
  group: Group
  combos: KeyCombo[]
  /** Text used instead of the formatted combos (display-only rows). */
  display?: { win: string; mac: string }
  /** Clipboard commands are executed by native copy/paste events. */
  native?: boolean
}

export const COMMANDS: Command[] = [
  { id: 'indent', label: '들이기 (하위 포함)', group: '구조 조작', combos: [{ key: 'Tab' }] },
  { id: 'outdent', label: '내밀기 (하위 포함)', group: '구조 조작', combos: [{ key: 'Tab', shift: true }] },
  { id: 'moveUp', label: '위로 이동', group: '구조 조작', combos: [{ key: 'ArrowUp', alt: true }] },
  { id: 'moveDown', label: '아래로 이동', group: '구조 조작', combos: [{ key: 'ArrowDown', alt: true }] },
  { id: 'addSibling', label: '아래에 필드 추가', group: '구조 조작', combos: [{ key: 'Enter', mod: true }] },
  { id: 'addChild', label: '하위 필드 추가', group: '구조 조작', combos: [{ key: 'Enter', mod: true, shift: true }] },
  {
    id: 'delete',
    label: '삭제',
    group: '구조 조작',
    combos: [{ key: 'Delete' }, { key: 'Backspace', macOnly: true }],
  },
  { id: 'collapse', label: '접기', group: '구조 조작', combos: [{ key: 'ArrowLeft', mod: true, shift: true }] },
  { id: 'expand', label: '펼치기', group: '구조 조작', combos: [{ key: 'ArrowRight', mod: true, shift: true }] },

  { id: 'navMove', label: '셀 이동', group: '이동 · 편집', combos: [], display: { win: '↑ ↓ ← →', mac: '↑ ↓ ← →' } },
  { id: 'editStart', label: '편집 시작', group: '이동 · 편집', combos: [], display: { win: 'F2 / Enter', mac: 'F2 / Enter' } },
  { id: 'editEnd', label: '편집 확정 / 취소', group: '이동 · 편집', combos: [], display: { win: 'Enter / Esc', mac: 'Enter / Esc' } },
  { id: 'dropdown', label: 'Occurrence 드롭다운 열기', group: '이동 · 편집', combos: [], display: { win: 'Alt+↓', mac: '⌥↓' } },
  { id: 'leaveGrid', label: '그리드에서 나가기', group: '이동 · 편집', combos: [], display: { win: 'Esc', mac: 'Esc' } },

  { id: 'rangeSelect', label: '범위 선택', group: '선택', combos: [], display: { win: 'Shift+↑↓ / Shift+클릭', mac: '⇧↑↓ / ⇧클릭' } },
  { id: 'toggleSelect', label: '개별 추가 선택', group: '선택', combos: [], display: { win: 'Ctrl+클릭', mac: '⌘클릭' } },
  { id: 'selectRow', label: '행 선택', group: '선택', combos: [{ key: ' ', shift: true }], display: { win: 'Shift+Space', mac: '⇧Space' } },
  { id: 'selectAll', label: '전체 선택', group: '선택', combos: [{ key: 'a', mod: true }] },

  { id: 'copy', label: '복사', group: '클립보드 · 기타', combos: [{ key: 'c', mod: true }], native: true },
  { id: 'cut', label: '잘라내기', group: '클립보드 · 기타', combos: [{ key: 'x', mod: true }], native: true },
  { id: 'paste', label: '붙여넣기 (형제로)', group: '클립보드 · 기타', combos: [{ key: 'v', mod: true }], native: true },
  { id: 'pasteChild', label: '붙여넣기 (자식으로)', group: '클립보드 · 기타', combos: [{ key: 'v', mod: true, shift: true }], native: true },
  { id: 'undo', label: '실행 취소', group: '클립보드 · 기타', combos: [{ key: 'z', mod: true }] },
  {
    id: 'redo',
    label: '다시 실행',
    group: '클립보드 · 기타',
    combos: [
      { key: 'y', mod: true, winOnly: true },
      { key: 'z', mod: true, shift: true },
    ],
  },
  { id: 'save', label: '저장', group: '클립보드 · 기타', combos: [{ key: 's', mod: true }] },
  { id: 'search', label: '검색', group: '클립보드 · 기타', combos: [{ key: 'f', mod: true }] },
  { id: 'help', label: '단축키 도움말', group: '클립보드 · 기타', combos: [{ key: '?', anyShift: true }, { key: '/', mod: true }] },
]

export const GROUPS: Group[] = ['구조 조작', '이동 · 편집', '선택', '클립보드 · 기타']

export const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)

const KEY_LABEL: Record<string, string> = {
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  ' ': 'Space',
  Delete: 'Delete',
  Backspace: 'Backspace',
}

export function formatCombo(c: KeyCombo, mac = IS_MAC): string {
  const key = KEY_LABEL[c.key] ?? (c.key.length === 1 ? c.key.toUpperCase() : c.key)
  if (mac) {
    return `${c.mod ? '⌘' : ''}${c.alt ? '⌥' : ''}${c.shift ? '⇧' : ''}${key}`
  }
  return [c.mod && 'Ctrl', c.alt && 'Alt', c.shift && 'Shift', key].filter(Boolean).join('+')
}

export function shortcutOf(id: CommandId, mac = IS_MAC): string {
  const cmd = COMMANDS.find((c) => c.id === id)
  if (!cmd) return ''
  if (cmd.display) return mac ? cmd.display.mac : cmd.display.win
  const combos = cmd.combos.filter((c) => !(mac ? c.winOnly : c.macOnly))
  return combos.map((c) => formatCombo(c, mac)).join(' / ')
}

export function labelOf(id: CommandId): string {
  return COMMANDS.find((c) => c.id === id)?.label ?? id
}

/** Find the command for a keyboard event (null when none). */
export function matchCommand(e: KeyboardEvent, mac = IS_MAC): Command | null {
  if (e.isComposing || e.key === 'Process') return null
  const mod = mac ? e.metaKey : e.ctrlKey
  for (const cmd of COMMANDS) {
    for (const c of cmd.combos) {
      if (mac ? c.winOnly : c.macOnly) continue
      if (!!c.mod !== mod) continue
      if (!!c.alt !== e.altKey) continue
      if (!c.anyShift && !!c.shift !== e.shiftKey) continue
      if (c.key.length === 1 ? e.key.toLowerCase() !== c.key.toLowerCase() : e.key !== c.key) continue
      return cmd
    }
  }
  return null
}
