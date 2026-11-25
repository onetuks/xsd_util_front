<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch, type Directive } from 'vue'
import AppIcon from './AppIcon.vue'
import { useEditor, type Col } from '../composables/useEditor'
import { matchCommand } from '../core/keymap'
import { buildIndex, flatten, topSelected } from '../core/tree'
import { OCCURRENCES, type FieldNode, type FlatRow } from '../core/types'
import { typeName } from '../core/xsd'

const emit = defineEmits<{ 'focus-search': [] }>()
const {
  doc,
  rows,
  fieldCount,
  selection,
  focusId,
  focusCol,
  editing,
  issues,
  searchHits,
  gridFocused,
  contextMenu,
  select,
  moveFocus,
  moveCol,
  startEdit,
  commitEdit,
  cancelEdit,
  run,
  toggleCollapsed,
  setAllCollapsed,
  removeAttr,
  dropAt,
  markPasteAsChild,
} = useEditor()

const ROW_H = 40
const INDENT = 22
const NAME_PAD = 8
const NAME_LEFT = 44 + 28 // # column + handle column
const COLUMNS = '44px 28px minmax(220px,1.4fr) 128px minmax(160px,1fr) 180px'

const scroller = ref<HTMLElement | null>(null)
const body = ref<HTMLElement | null>(null)

const vAutofocus: Directive<HTMLInputElement | HTMLSelectElement, boolean | undefined> = {
  mounted(el, binding) {
    el.focus({ preventScroll: true })
    if (el instanceof HTMLInputElement) {
      if (binding.value) el.select()
      else el.setSelectionRange(el.value.length, el.value.length)
    } else {
      try {
        el.showPicker()
      } catch {
        /* showPicker not supported */
      }
    }
  },
}

function focus() {
  scroller.value?.focus({ preventScroll: true })
  if (!focusId.value && rows.value.length > 1) select(rows.value[1].node.id)
}
defineExpose({ focus })
onMounted(() => {
  if (!editing.value) focus()
})

function onFocusIn() {
  gridFocused.value = true
}
function onFocusOut(e: FocusEvent) {
  const next = e.relatedTarget as Node | null
  if (next && scroller.value?.contains(next)) return
  gridFocused.value = false
}

// keep the focused row visible
watch(focusId, async (id) => {
  if (!id) return
  await nextTick()
  body.value?.querySelector(`[data-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'nearest' })
})

// ---------------------------------------------------------------- keyboard
function onKeydown(e: KeyboardEvent) {
  if (editing.value) return
  if (e.isComposing || e.key === 'Process') {
    // IME (한글) input while navigating: open the editor so typing continues there
    if (!e.isComposing && focusId.value && (focusCol.value === 'name' || focusCol.value === 'desc')) startEdit(focusCol.value, '')
    return
  }
  if (drag.value) {
    if (e.key === 'Escape') cancelDrag()
    return
  }
  const cmd = matchCommand(e)
  if (cmd) {
    if (cmd.id === 'search') {
      e.preventDefault()
      emit('focus-search')
      return
    }
    if (cmd.id === 'pasteChild') {
      markPasteAsChild()
      return // native paste event follows
    }
    if (cmd.native) return
    e.preventDefault()
    run(cmd.id)
    return
  }
  const plain = !e.ctrlKey && !e.metaKey && !e.altKey
  switch (e.key) {
    case 'ArrowUp':
    case 'ArrowDown':
      if (e.ctrlKey || e.metaKey || e.altKey) return
      e.preventDefault()
      moveFocus(e.key === 'ArrowUp' ? -1 : 1, e.shiftKey)
      return
    case 'ArrowLeft':
    case 'ArrowRight':
      if (!plain || e.shiftKey) return
      e.preventDefault()
      moveCol(e.key === 'ArrowLeft' ? -1 : 1)
      return
    case 'Home':
    case 'End':
      e.preventDefault()
      moveFocus(e.key === 'Home' ? -Infinity : Infinity)
      return
    case 'Enter':
    case 'F2':
      if (!plain) return
      e.preventDefault()
      if (!focusId.value) focus()
      else startEdit(focusCol.value)
      return
    case 'Escape':
      e.preventDefault()
      if (contextMenu.value) contextMenu.value = null
      else scroller.value?.blur()
      return
  }
  if (plain && e.key.length === 1 && e.key !== ' ' && (focusCol.value === 'name' || focusCol.value === 'desc')) {
    e.preventDefault()
    startEdit(focusCol.value, e.key)
  }
}

// ---------------------------------------------------------------- cell editing
function editValue(node: FieldNode, col: Col): string {
  if (editing.value?.initial !== undefined) return editing.value.initial
  return col === 'name' ? node.name : col === 'desc' ? node.desc : node.occ
}

function finishEdit(value: string) {
  commitEdit(value)
  nextTick(() => scroller.value?.focus({ preventScroll: true }))
}

function onEditKey(e: KeyboardEvent) {
  e.stopPropagation()
  if (e.isComposing) return
  const el = e.target as HTMLInputElement
  if (e.key === 'Enter') {
    e.preventDefault()
    finishEdit(el.value)
  } else if (e.key === 'Escape') {
    e.preventDefault()
    cancelEdit()
    nextTick(() => scroller.value?.focus({ preventScroll: true }))
  } else if (e.key === 'Tab') {
    e.preventDefault()
    finishEdit(el.value)
    run(e.shiftKey ? 'outdent' : 'indent')
  }
}

function onEditBlur(e: FocusEvent) {
  if (editing.value) commitEdit((e.target as HTMLInputElement).value)
}

function onOccKey(e: KeyboardEvent) {
  e.stopPropagation()
  if (e.key === 'Escape') {
    e.preventDefault()
    cancelEdit()
    nextTick(() => scroller.value?.focus({ preventScroll: true }))
  }
}

// ---------------------------------------------------------------- mouse
function colOf(target: EventTarget | null): Col | null {
  const el = (target as HTMLElement | null)?.closest('[data-col]') as HTMLElement | null
  return (el?.dataset.col as Col | undefined) ?? null
}

function onRowMouseDown(row: FlatRow, e: MouseEvent) {
  if (e.button !== 0) return
  const t = e.target as HTMLElement
  if (t.closest('input, select, button, [data-handle]')) return
  e.preventDefault()
  const mod = e.ctrlKey || e.metaKey
  select(row.node.id, { range: e.shiftKey, toggle: mod })
  const col = colOf(e.target)
  if (col) focusCol.value = col
  scroller.value?.focus({ preventScroll: true })
}

function onRowDblClick(row: FlatRow, e: MouseEvent) {
  const col = colOf(e.target)
  if (!col || (e.target as HTMLElement).closest('button')) return
  select(row.node.id)
  startEdit(col)
}

function onRowContextMenu(row: FlatRow, e: MouseEvent) {
  e.preventDefault()
  if (!selection.has(row.node.id)) select(row.node.id)
  scroller.value?.focus({ preventScroll: true })
  contextMenu.value = { x: e.clientX, y: e.clientY }
}

// ---------------------------------------------------------------- drag & drop
interface DropTarget {
  parentId: string
  parentLabel: string
  index: number
  level: number
  y: number
}
const drag = ref<{
  ids: string[]
  hidden: Set<string>
  label: string
  startX: number
  startY: number
  startLevel: number
  active: boolean
  x: number
  y: number
  target: DropTarget | null
} | null>(null)

function onHandleDown(row: FlatRow, e: PointerEvent) {
  if (row.level === 0 || e.button !== 0) return
  e.preventDefault()
  if (!selection.has(row.node.id)) select(row.node.id)
  scroller.value?.focus({ preventScroll: true })
  const tops = topSelected(doc.root, selection)
  if (!tops.length) return
  const hidden = new Set<string>()
  tops.forEach((n) => flatten(n, true).forEach((r) => hidden.add(r.node.id)))
  const index = buildIndex(doc.root)
  drag.value = {
    ids: tops.map((n) => n.id),
    hidden,
    label: tops.length > 1 ? `${tops[0].name || '(이름 없음)'} 외 ${tops.length - 1}개` : tops[0].name || '(이름 없음)',
    startX: e.clientX,
    startY: e.clientY,
    startLevel: index.get(tops[0].id)?.level ?? 1,
    active: false,
    x: e.clientX,
    y: e.clientY,
    target: null,
  }
  window.addEventListener('pointermove', onDragMove)
  window.addEventListener('pointerup', onDragEnd)
}

function computeTarget(clientX: number, clientY: number): DropTarget | null {
  const d = drag.value
  if (!d || !body.value) return null
  const list = rows.value
  const rect = body.value.getBoundingClientRect()
  const g = Math.max(1, Math.min(list.length, Math.round((clientY - rect.top) / ROW_H)))
  let p = g - 1
  while (p > 0 && d.hidden.has(list[p].node.id)) p--
  let n = g
  while (n < list.length && d.hidden.has(list[n].node.id)) n++
  const prev = list[p]
  const next = list[n] as FlatRow | undefined
  const maxL = prev.level + 1
  const minL = Math.min(maxL, Math.max(1, next ? next.level : 1))
  const desired = d.startLevel + Math.round((clientX - d.startX) / INDENT)
  const level = Math.max(minL, Math.min(maxL, desired))

  let parent: FieldNode
  let index: number
  if (level === prev.level + 1) {
    parent = prev.node
    index = 0
  } else {
    const idx = buildIndex(doc.root)
    let cur = prev.node
    let curLevel = prev.level
    while (curLevel > level) {
      cur = idx.get(cur.id)!.parent!
      curLevel--
    }
    const loc = idx.get(cur.id)!
    parent = loc.parent!
    index = loc.index + 1
  }
  const parentLabel = parent === doc.root ? typeName(doc) : parent.name || '(이름 없음)'
  return { parentId: parent.id, parentLabel, index, level, y: g * ROW_H }
}

function onDragMove(e: PointerEvent) {
  const d = drag.value
  if (!d) return
  if (!d.active && Math.hypot(e.clientX - d.startX, e.clientY - d.startY) < 4) return
  d.active = true
  d.x = e.clientX
  d.y = e.clientY
  d.target = computeTarget(e.clientX, e.clientY)
}

function onDragEnd() {
  const d = drag.value
  if (d?.active && d.target) dropAt(d.ids, d.target.parentId, d.target.index)
  cancelDrag()
}

function cancelDrag() {
  drag.value = null
  window.removeEventListener('pointermove', onDragMove)
  window.removeEventListener('pointerup', onDragEnd)
}
onBeforeUnmount(cancelDrag)

// ---------------------------------------------------------------- view helpers
const rootLabel = computed(() => typeName(doc))

function rowClass(row: FlatRow) {
  const id = row.node.id
  if (selection.has(id)) return 'bg-accent-soft shadow-[inset_3px_0_0_var(--color-accent)]'
  if (searchHits.value.has(id)) return 'bg-[#FFF7D6]'
  return 'bg-white hover:bg-[#FAFBFC]'
}

function cellRing(row: FlatRow, col: Col) {
  return gridFocused.value && focusId.value === row.node.id && focusCol.value === col && !editing.value
    ? 'outline-2 -outline-offset-2 outline-accent'
    : ''
}

function attrTitle(a: { name: string; value: string; mode: string }) {
  return a.mode === 'declare' ? `${a.name} (선언만)` : `${a.name}="${a.value}" (${a.mode})`
}

const isEditing = (row: FlatRow, col: Col) => editing.value?.id === row.node.id && editing.value.col === col
</script>

<template>
  <section aria-label="필드 구조" class="flex max-h-[calc(100vh-190px)] min-h-[420px] flex-col overflow-hidden rounded-[10px] border border-line bg-white">
    <div class="flex items-center justify-between border-b border-line px-4 py-3">
      <div class="font-bold">
        필드 구조 <span class="text-[13px] font-normal text-muted">{{ fieldCount }}개 필드</span>
      </div>
      <div class="flex gap-3 text-[13px]">
        <button type="button" class="text-accent hover:text-accent-dark" @click="setAllCollapsed(false)">모두 펼치기</button>
        <button type="button" class="text-accent hover:text-accent-dark" @click="setAllCollapsed(true)">모두 접기</button>
      </div>
    </div>

    <div
      ref="scroller"
      tabindex="0"
      role="treegrid"
      aria-label="필드 구조 편집"
      aria-multiselectable="true"
      class="min-h-0 flex-1 overflow-auto outline-none"
      @keydown="onKeydown"
      @focusin="onFocusIn"
      @focusout="onFocusOut"
    >
      <div class="min-w-[760px]">
        <div
          role="row"
          class="sticky top-0 z-10 grid h-9 items-center border-b border-line bg-head text-xs font-medium text-muted"
          :style="{ gridTemplateColumns: COLUMNS }"
        >
          <div role="columnheader" class="text-center">#</div>
          <div role="columnheader"><span class="sr-only">이동 핸들</span></div>
          <div role="columnheader" class="pl-2">필드명</div>
          <div role="columnheader" class="pl-2">Occurrence</div>
          <div role="columnheader" class="pl-2">Description</div>
          <div role="columnheader" class="pl-2">속성</div>
        </div>

        <div ref="body" class="relative select-none">
          <div
            v-for="(row, i) in rows"
            :key="row.node.id"
            role="row"
            :data-id="row.node.id"
            :aria-level="row.level + 1"
            :aria-selected="selection.has(row.node.id)"
            :aria-expanded="row.node.children.length ? !row.node.collapsed : undefined"
            class="grid h-10 items-center border-b border-line-soft"
            :class="[rowClass(row), drag?.active && drag.hidden.has(row.node.id) && 'opacity-35']"
            :style="{ gridTemplateColumns: COLUMNS }"
            @mousedown="onRowMouseDown(row, $event)"
            @dblclick="onRowDblClick(row, $event)"
            @contextmenu="onRowContextMenu(row, $event)"
          >
            <div class="text-center font-mono text-xs text-muted">{{ i + 1 }}</div>
            <div
              data-handle
              aria-hidden="true"
              class="flex h-full items-center justify-center text-sm text-faint"
              :class="row.level > 0 ? 'cursor-grab hover:text-ink-2 active:cursor-grabbing' : 'opacity-0'"
              @pointerdown="onHandleDown(row, $event)"
            >
              ⋮⋮
            </div>

            <!-- name -->
            <div
              role="gridcell"
              data-col="name"
              class="flex h-full min-w-0 items-center gap-1.5 font-mono text-[13px]"
              :class="[cellRing(row, 'name'), row.node.children.length ? 'font-medium' : '']"
              :style="{ paddingLeft: `${NAME_PAD + row.level * INDENT}px` }"
            >
              <button
                v-if="row.node.children.length"
                type="button"
                tabindex="-1"
                :aria-label="row.node.collapsed ? '펼치기' : '접기'"
                class="flex size-4 shrink-0 items-center justify-center text-[11px] text-muted hover:text-ink"
                @mousedown.prevent
                @click="toggleCollapsed(row.node.id)"
              >
                {{ row.node.collapsed ? '▸' : '▾' }}
              </button>
              <span v-else class="w-4 shrink-0"></span>

              <template v-if="row.level === 0">
                <span class="truncate">{{ rootLabel }}</span>
                <span class="rounded border border-control px-1.5 py-px font-sans text-[11px] font-normal text-muted">루트</span>
              </template>
              <input
                v-else-if="isEditing(row, 'name')"
                v-autofocus="editing?.initial === undefined"
                :value="editValue(row.node, 'name')"
                spellcheck="false"
                aria-label="필드명"
                class="h-8 min-w-0 flex-1 rounded border border-accent bg-white px-1.5 font-mono text-[13px] outline-none"
                @keydown="onEditKey"
                @blur="onEditBlur"
              />
              <template v-else>
                <span v-if="row.node.name" class="truncate">{{ row.node.name }}</span>
                <span v-else class="font-sans text-muted italic">(이름 없음)</span>
                <span v-if="row.node.collapsed" class="font-sans text-[11px] text-muted">+{{ row.node.children.length }}</span>
              </template>
              <span v-if="issues.get(row.node.id)" :title="issues.get(row.node.id)" class="ml-auto shrink-0 pr-2 text-[#B45309]">
                <AppIcon name="warn" :size="14" />
                <span class="sr-only">{{ issues.get(row.node.id) }}</span>
              </span>
            </div>

            <!-- occurrence -->
            <div role="gridcell" data-col="occ" class="flex h-full items-center pl-2 font-mono text-xs" :class="cellRing(row, 'occ')">
              <span v-if="row.level === 0" class="text-muted">1..1</span>
              <select
                v-else-if="isEditing(row, 'occ')"
                v-autofocus
                :value="row.node.occ"
                aria-label="Occurrence"
                class="h-8 w-[116px] rounded border border-accent bg-white font-mono text-xs outline-none"
                @change="finishEdit(($event.target as HTMLSelectElement).value)"
                @keydown="onOccKey"
                @blur="cancelEdit"
              >
                <option v-for="o in OCCURRENCES" :key="o" :value="o">{{ o }}</option>
              </select>
              <span v-else>{{ row.node.occ }}</span>
            </div>

            <!-- description -->
            <div role="gridcell" data-col="desc" class="flex h-full min-w-0 items-center pl-2 text-ink-2" :class="cellRing(row, 'desc')">
              <input
                v-if="isEditing(row, 'desc')"
                v-autofocus="editing?.initial === undefined"
                :value="editValue(row.node, 'desc')"
                aria-label="Description"
                class="mr-2 h-8 min-w-0 flex-1 rounded border border-accent bg-white px-1.5 text-sm outline-none"
                @keydown="onEditKey"
                @blur="onEditBlur"
              />
              <span v-else class="truncate">{{ row.node.desc }}</span>
            </div>

            <!-- attributes -->
            <div role="gridcell" data-col="attrs" class="flex h-full flex-wrap items-center gap-1 pl-2" :class="cellRing(row, 'attrs')">
              <span
                v-for="a in row.node.attrs"
                :key="a.name"
                class="group/attr flex items-center gap-0.5 rounded bg-attr-soft py-0.5 pr-1 pl-1.5 font-mono text-[11px] text-attr"
                :title="attrTitle(a)"
              >
                {{ a.name }}
                <button
                  type="button"
                  tabindex="-1"
                  :aria-label="`${a.name} 속성 삭제`"
                  class="hidden size-3.5 items-center justify-center rounded hover:bg-[#C7E8E4] group-hover/attr:flex"
                  @mousedown.prevent
                  @click="removeAttr(row.node.id, a.name)"
                >
                  <AppIcon name="close" :size="10" />
                </button>
              </span>
            </div>
          </div>

          <!-- drop indicator -->
          <template v-if="drag?.active && drag.target">
            <div
              class="pointer-events-none absolute right-4 h-[3px] rounded bg-accent"
              :style="{ top: `${drag.target.y - 2}px`, left: `${NAME_LEFT + NAME_PAD + drag.target.level * INDENT}px` }"
            ></div>
            <div
              class="pointer-events-none absolute size-[11px] rounded-full border-[3px] border-accent bg-white"
              :style="{ top: `${drag.target.y - 6}px`, left: `${NAME_LEFT + NAME_PAD + drag.target.level * INDENT - 6}px` }"
            ></div>
            <div
              v-for="l in drag.target.level"
              :key="l"
              class="pointer-events-none absolute w-0 border-l-2"
              :class="l === drag.target.level ? 'border-accent' : 'border-dashed border-[#C3CBD6]'"
              :style="{ top: `${drag.target.y - 28}px`, height: '56px', left: `${NAME_LEFT + NAME_PAD + l * INDENT}px` }"
            ></div>
          </template>
        </div>
      </div>
    </div>

    <!-- drag ghost -->
    <Teleport to="body">
      <div
        v-if="drag?.active"
        class="pointer-events-none fixed z-50 flex h-10 -rotate-1 items-center gap-2 rounded-md border border-accent bg-white px-3 font-mono text-[13px] shadow-[0_10px_24px_rgba(20,23,28,0.2)]"
        :style="{ left: `${drag.x + 14}px`, top: `${drag.y - 20}px` }"
      >
        <span class="text-accent" aria-hidden="true">⋮⋮</span>
        {{ drag.label }}
        <span v-if="drag.target" class="rounded bg-accent px-2 py-0.5 font-sans text-xs text-white">
          {{ drag.target.parentLabel }} 하위 · 레벨 {{ drag.target.level }}
        </span>
      </div>
    </Teleport>
  </section>
</template>
