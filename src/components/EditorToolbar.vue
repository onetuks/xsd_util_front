<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { api, type SnippetSummary } from '../api/client'
import ToolButton from './ToolButton.vue'
import AppIcon from './AppIcon.vue'
import JdbcAttrPanel from './JdbcAttrPanel.vue'
import { useEditor } from '../composables/useEditor'
import { OCCURRENCES } from '../core/types'
import { shortcutOf, type CommandId } from '../core/keymap'

const emit = defineEmits<{ 'focus-grid': [] }>()
const {
  doc,
  run,
  canUndo,
  canRedo,
  selection,
  focusId,
  occMenuOpen,
  jdbcPanelOpen,
  helpOpen,
  searchQuery,
  searchHits,
  rows,
  select,
  setOccurrence,
  saveSelectionAsSnippet,
  insertSnippet,
  showToast,
} = useEditor()

const snippetMenuOpen = ref(false)
const snippets = ref<SnippetSummary[] | null>(null)
const snippetError = ref('')

async function toggleSnippets() {
  snippetMenuOpen.value = !snippetMenuOpen.value
  if (!snippetMenuOpen.value) return
  snippetError.value = ''
  try {
    snippets.value = await api.listSnippets()
  } catch (e) {
    snippets.value = []
    snippetError.value = e instanceof Error ? e.message : String(e)
  }
}

async function pickSnippet(id: number) {
  snippetMenuOpen.value = false
  emit('focus-grid')
  await insertSnippet(id)
}

async function saveSnippet() {
  snippetMenuOpen.value = false
  await saveSelectionAsSnippet()
  emit('focus-grid')
}

async function removeSnippet(s: SnippetSummary) {
  if (!window.confirm(`이 스니펫을 삭제할까요?\n${s.title}`)) return
  try {
    await api.deleteSnippet(s.id)
    snippets.value = (snippets.value ?? []).filter((x) => x.id !== s.id)
  } catch (e) {
    showToast(e instanceof Error ? e.message : String(e))
  }
}

const pasteMenuOpen = ref(false)
const searchInput = ref<HTMLInputElement | null>(null)
const root = ref<HTMLElement | null>(null)

const hasTarget = computed(() => [...selection].some((id) => id !== doc.root.id) || (!!focusId.value && focusId.value !== doc.root.id))

function exec(id: CommandId) {
  emit('focus-grid')
  run(id)
}

function onPasteMenu(asChild: boolean) {
  pasteMenuOpen.value = false
  exec(asChild ? 'pasteChild' : 'paste')
}

function focusSearch() {
  searchInput.value?.focus()
  searchInput.value?.select()
}

let hitCursor = -1
function nextHit(dir = 1) {
  const ids = rows.value.map((r) => r.node.id).filter((id) => searchHits.value.has(id))
  if (!ids.length) return
  hitCursor = (hitCursor + dir + ids.length) % ids.length
  select(ids[hitCursor])
}

function onSearchKey(e: KeyboardEvent) {
  if (e.isComposing) return
  if (e.key === 'Enter') {
    e.preventDefault()
    nextHit(e.shiftKey ? -1 : 1)
  } else if (e.key === 'Escape') {
    searchQuery.value = ''
    emit('focus-grid')
  }
}

function onDocMouseDown(e: MouseEvent) {
  if (!root.value?.contains(e.target as Node)) {
    pasteMenuOpen.value = false
    occMenuOpen.value = false
    snippetMenuOpen.value = false
  }
}
onMounted(() => document.addEventListener('mousedown', onDocMouseDown))
onBeforeUnmount(() => document.removeEventListener('mousedown', onDocMouseDown))

defineExpose({ focusSearch })
</script>

<template>
  <div
    ref="root"
    role="toolbar"
    aria-label="편집 도구"
    class="relative flex flex-wrap items-center gap-1.5 border-b border-line bg-white px-6 py-2"
  >
    <ToolButton icon="plus" label="필드 추가" command="addSibling" @click="exec('addSibling')" />
    <ToolButton icon="child" label="하위 추가" command="addChild" @click="exec('addChild')" />
    <div class="mx-1 h-6 w-px bg-line"></div>

    <ToolButton icon="outdent" icon-only command="outdent" :disabled="!hasTarget" @click="exec('outdent')" />
    <ToolButton icon="indent" icon-only command="indent" :disabled="!hasTarget" @click="exec('indent')" />
    <ToolButton icon="up" icon-only command="moveUp" :disabled="!hasTarget" @click="exec('moveUp')" />
    <ToolButton icon="down" icon-only command="moveDown" :disabled="!hasTarget" @click="exec('moveDown')" />
    <div class="mx-1 h-6 w-px bg-line"></div>

    <ToolButton label="복사" command="copy" :disabled="!hasTarget" @click="exec('copy')" />
    <div class="relative">
      <ToolButton label="붙여넣기" tooltip="붙여넣기" :active="pasteMenuOpen" @click="pasteMenuOpen = !pasteMenuOpen">
        <AppIcon name="chevron" :size="12" />
      </ToolButton>
      <div
        v-if="pasteMenuOpen"
        role="menu"
        class="absolute top-[42px] left-0 z-40 flex w-60 flex-col rounded-lg border border-control bg-white p-1.5 shadow-[0_12px_32px_rgba(20,23,28,0.18)]"
      >
        <button
          v-for="asChild in [false, true]"
          :key="String(asChild)"
          type="button"
          role="menuitem"
          class="flex h-8 items-center justify-between rounded px-2.5 text-left text-[13px] hover:bg-[#EEF1F5]"
          @mousedown.prevent
          @click="onPasteMenu(asChild)"
        >
          <span>{{ asChild ? '자식으로 붙여넣기' : '아래에 붙여넣기 (형제로)' }}</span>
          <span class="font-mono text-[11px] text-muted">{{ shortcutOf(asChild ? 'pasteChild' : 'paste') }}</span>
        </button>
      </div>
    </div>
    <ToolButton label="삭제" command="delete" danger :disabled="!hasTarget" @click="exec('delete')" />
    <div class="mx-1 h-6 w-px bg-line"></div>

    <div class="relative">
      <ToolButton label="Occurrence" tooltip="Occurrence 일괄 변경" :active="occMenuOpen" :disabled="!hasTarget" @click="occMenuOpen = !occMenuOpen">
        <AppIcon name="chevron" :size="12" />
      </ToolButton>
      <div
        v-if="occMenuOpen"
        role="menu"
        class="absolute top-[42px] left-0 z-40 flex w-44 flex-col rounded-lg border border-control bg-white p-1.5 shadow-[0_12px_32px_rgba(20,23,28,0.18)]"
      >
        <button
          v-for="o in OCCURRENCES"
          :key="o"
          type="button"
          role="menuitem"
          class="flex h-8 items-center rounded px-2.5 text-left font-mono text-[13px] hover:bg-[#EEF1F5]"
          @mousedown.prevent
          @click="setOccurrence(o); emit('focus-grid')"
        >
          {{ o }}
        </button>
      </div>
    </div>
    <div class="relative" data-jdbc-toggle>
      <ToolButton label="JDBC 속성" tooltip="JDBC 속성 적용" :active="jdbcPanelOpen" :disabled="!hasTarget" @click="jdbcPanelOpen = !jdbcPanelOpen">
        <AppIcon name="chevron" :size="12" />
      </ToolButton>
      <JdbcAttrPanel v-if="jdbcPanelOpen" class="absolute top-[42px] left-0 z-40" @done="emit('focus-grid')" />
    </div>
    <div class="relative">
      <ToolButton label="스니펫" tooltip="자주 쓰는 구조" :active="snippetMenuOpen" @click="toggleSnippets">
        <AppIcon name="chevron" :size="12" />
      </ToolButton>
      <div
        v-if="snippetMenuOpen"
        role="menu"
        class="absolute top-[42px] left-0 z-40 flex w-72 flex-col rounded-lg border border-control bg-white p-1.5 shadow-[0_12px_32px_rgba(20,23,28,0.18)]"
      >
        <button
          type="button"
          role="menuitem"
          :disabled="!hasTarget"
          class="flex h-8 items-center rounded px-2.5 text-left text-[13px] text-accent hover:bg-[#EEF1F5] disabled:opacity-40"
          @mousedown.prevent
          @click="saveSnippet"
        >
          + 선택한 구조를 스니펫으로 저장
        </button>
        <div class="mx-1.5 my-1 h-px bg-line"></div>
        <p v-if="snippets === null" class="px-2.5 py-1.5 text-xs text-muted">불러오는 중…</p>
        <p v-else-if="snippetError" class="px-2.5 py-1.5 text-xs text-danger">{{ snippetError }}</p>
        <p v-else-if="!snippets.length" class="px-2.5 py-1.5 text-xs text-muted">저장된 스니펫이 없습니다</p>
        <div v-for="s in snippets ?? []" :key="s.id" class="group flex items-center rounded hover:bg-[#EEF1F5]">
          <button
            type="button"
            role="menuitem"
            class="flex min-w-0 flex-1 flex-col items-start px-2.5 py-1.5 text-left"
            :title="s.description ?? undefined"
            @mousedown.prevent
            @click="pickSnippet(s.id)"
          >
            <span class="truncate text-[13px]">{{ s.title }}</span>
            <span class="text-[11px] text-muted">필드 {{ s.fieldCount }}개 · 선택 행 아래에 삽입</span>
          </button>
          <button
            type="button"
            :aria-label="`${s.title} 삭제`"
            class="mr-1 flex size-7 items-center justify-center rounded text-muted opacity-0 group-hover:opacity-100 hover:text-danger focus:opacity-100"
            @mousedown.prevent
            @click="removeSnippet(s)"
          >
            <AppIcon name="close" :size="10" />
          </button>
        </div>
      </div>
    </div>
    <div class="mx-1 h-6 w-px bg-line"></div>

    <ToolButton icon="undo" icon-only command="undo" :disabled="!canUndo" @click="exec('undo')" />
    <ToolButton icon="redo" icon-only command="redo" :disabled="!canRedo" @click="exec('redo')" />

    <div class="flex-[1_1_24px]"></div>

    <label class="flex h-9 items-center gap-1.5 rounded-md border border-control bg-white px-2.5 text-[13px] text-muted focus-within:border-accent">
      <AppIcon name="search" :size="14" />
      <span class="sr-only">필드 검색</span>
      <input
        ref="searchInput"
        v-model="searchQuery"
        type="search"
        :placeholder="`필드 검색 (${shortcutOf('search')})`"
        class="w-40 bg-transparent text-[13px] text-ink outline-none"
        @keydown="onSearchKey"
      />
      <span v-if="searchQuery" class="font-mono text-[11px]">{{ searchHits.size }}</span>
    </label>
    <button
      type="button"
      aria-label="단축키 도움말"
      :title="`단축키 도움말 (${shortcutOf('help')})`"
      class="size-9 rounded-md border border-control bg-white text-sm font-bold text-ink hover:bg-head"
      @click="helpOpen = true"
    >
      ?
    </button>
  </div>
</template>
