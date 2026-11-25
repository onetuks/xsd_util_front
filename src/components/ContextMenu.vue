<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useEditor } from '../composables/useEditor'
import { labelOf, shortcutOf, type CommandId } from '../core/keymap'
import { OCCURRENCES } from '../core/types'

const emit = defineEmits<{ 'focus-grid': [] }>()
const { contextMenu, run, setOccurrence, jdbcPanelOpen, selection, doc } = useEditor()

type Entry = { kind: 'cmd'; id: CommandId; danger?: boolean } | { kind: 'sep' } | { kind: 'occ' } | { kind: 'jdbc' }
const ENTRIES: Entry[] = [
  { kind: 'cmd', id: 'addSibling' },
  { kind: 'cmd', id: 'addChild' },
  { kind: 'sep' },
  { kind: 'cmd', id: 'indent' },
  { kind: 'cmd', id: 'outdent' },
  { kind: 'cmd', id: 'moveUp' },
  { kind: 'cmd', id: 'moveDown' },
  { kind: 'sep' },
  { kind: 'cmd', id: 'copy' },
  { kind: 'cmd', id: 'cut' },
  { kind: 'cmd', id: 'paste' },
  { kind: 'cmd', id: 'pasteChild' },
  { kind: 'sep' },
  { kind: 'occ' },
  { kind: 'jdbc' },
  { kind: 'sep' },
  { kind: 'cmd', id: 'delete', danger: true },
]

const menu = ref<HTMLElement | null>(null)
const occOpen = ref(false)
const pos = ref({ x: 0, y: 0 })
const onlyRoot = computed(() => [...selection].every((id) => id === doc.root.id))
const NEEDS_FIELD: CommandId[] = ['indent', 'outdent', 'moveUp', 'moveDown', 'copy', 'cut', 'delete']

watch(contextMenu, async (cm) => {
  occOpen.value = false
  if (!cm) {
    detach()
    return
  }
  pos.value = { x: cm.x, y: cm.y }
  await nextTick()
  const el = menu.value
  if (el) {
    const r = el.getBoundingClientRect()
    pos.value = {
      x: Math.min(cm.x, window.innerWidth - r.width - 8),
      y: Math.min(cm.y, window.innerHeight - r.height - 8),
    }
    el.querySelector<HTMLButtonElement>('button:not([disabled])')?.focus()
  }
  document.addEventListener('mousedown', onOutside)
  window.addEventListener('keydown', onKey, true)
  window.addEventListener('resize', close)
})

function detach() {
  document.removeEventListener('mousedown', onOutside)
  window.removeEventListener('keydown', onKey, true)
  window.removeEventListener('resize', close)
}
onBeforeUnmount(detach)

function close() {
  contextMenu.value = null
}
function onOutside(e: MouseEvent) {
  if (!menu.value?.contains(e.target as Node)) close()
}
function onKey(e: KeyboardEvent) {
  const items = [...(menu.value?.querySelectorAll<HTMLButtonElement>('button:not([disabled])') ?? [])]
  const i = items.indexOf(document.activeElement as HTMLButtonElement)
  if (e.key === 'Escape') {
    e.preventDefault()
    e.stopPropagation()
    close()
    emit('focus-grid')
  } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault()
    e.stopPropagation()
    const next = items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]
    next?.focus()
  }
}

function exec(id: CommandId) {
  close()
  emit('focus-grid')
  run(id)
}
function pickOcc(o: (typeof OCCURRENCES)[number]) {
  close()
  emit('focus-grid')
  setOccurrence(o)
}
function openJdbc() {
  close()
  emit('focus-grid')
  jdbcPanelOpen.value = true
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="contextMenu"
      ref="menu"
      role="menu"
      aria-label="필드 메뉴"
      class="fixed z-50 flex w-[300px] flex-col rounded-lg border border-control bg-white p-1.5 text-[13px] shadow-[0_12px_32px_rgba(20,23,28,0.18)]"
      :style="{ left: `${pos.x}px`, top: `${pos.y}px` }"
      @contextmenu.prevent
    >
      <template v-for="(e, i) in ENTRIES" :key="i">
        <div v-if="e.kind === 'sep'" role="separator" class="mx-1.5 my-1 h-px bg-line"></div>
        <button
          v-else-if="e.kind === 'cmd'"
          type="button"
          role="menuitem"
          :disabled="onlyRoot && NEEDS_FIELD.includes(e.id)"
          class="flex h-[30px] items-center justify-between rounded px-2.5 text-left outline-none hover:bg-[#EEF1F5] focus:bg-[#EEF1F5] disabled:opacity-40"
          :class="e.danger ? 'text-danger' : 'text-ink'"
          @mousedown.prevent
          @click="exec(e.id)"
        >
          <span>{{ labelOf(e.id) }}</span>
          <span class="font-mono text-[11px] text-muted">{{ shortcutOf(e.id) }}</span>
        </button>
        <div v-else-if="e.kind === 'occ'" class="relative" @mouseenter="occOpen = true" @mouseleave="occOpen = false">
          <button
            type="button"
            role="menuitem"
            aria-haspopup="menu"
            :aria-expanded="occOpen"
            :disabled="onlyRoot"
            class="flex h-[30px] w-full items-center justify-between rounded px-2.5 text-left outline-none hover:bg-[#EEF1F5] focus:bg-[#EEF1F5] disabled:opacity-40"
            @mousedown.prevent
            @click="occOpen = !occOpen"
            @keydown.right.prevent="occOpen = true"
          >
            <span>Occurrence</span><span class="text-[11px] text-muted">▸</span>
          </button>
          <div
            v-if="occOpen && !onlyRoot"
            role="menu"
            class="absolute top-0 left-full ml-1 flex w-40 flex-col rounded-lg border border-control bg-white p-1.5 shadow-[0_12px_32px_rgba(20,23,28,0.18)]"
          >
            <button
              v-for="o in OCCURRENCES"
              :key="o"
              type="button"
              role="menuitem"
              class="flex h-[30px] items-center rounded px-2.5 text-left font-mono outline-none hover:bg-[#EEF1F5] focus:bg-[#EEF1F5]"
              @mousedown.prevent
              @click="pickOcc(o)"
            >
              {{ o }}
            </button>
          </div>
        </div>
        <button
          v-else-if="e.kind === 'jdbc'"
          type="button"
          role="menuitem"
          :disabled="onlyRoot"
          class="flex h-[30px] items-center justify-between rounded px-2.5 text-left outline-none hover:bg-[#EEF1F5] focus:bg-[#EEF1F5] disabled:opacity-40"
          @mousedown.prevent
          @click="openJdbc"
        >
          <span>JDBC 속성</span><span class="text-[11px] text-muted">…</span>
        </button>
      </template>
    </div>
  </Teleport>
</template>
