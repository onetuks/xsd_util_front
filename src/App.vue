<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import AppHeader from './components/AppHeader.vue'
import EditorToolbar from './components/EditorToolbar.vue'
import FieldGrid from './components/FieldGrid.vue'
import XsdPreview from './components/XsdPreview.vue'
import StatusBar from './components/StatusBar.vue'
import EmptyState from './components/EmptyState.vue'
import ContextMenu from './components/ContextMenu.vue'
import ShortcutsModal from './components/ShortcutsModal.vue'
import DocumentDrawer from './components/DocumentDrawer.vue'
import ImportDialog from './components/ImportDialog.vue'
import { useEditor } from './composables/useEditor'
import { IS_MAC } from './core/keymap'

const ed = useEditor()
const grid = ref<InstanceType<typeof FieldGrid> | null>(null)
const toolbar = ref<InstanceType<typeof EditorToolbar> | null>(null)

function isFormField(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false
  return el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)
}

// Structure clipboard only while the grid (or the empty state) has focus.
function onCopy(e: ClipboardEvent) {
  if (ed.gridFocused.value && !isFormField(e.target)) ed.onCopy(e)
}
function onCut(e: ClipboardEvent) {
  if (ed.gridFocused.value && !isFormField(e.target)) ed.onCopy(e, true)
}
function onPaste(e: ClipboardEvent) {
  if (ed.gridFocused.value && !isFormField(e.target)) ed.onPaste(e)
}

// App-wide keys: Ctrl+S anywhere, "?" when not typing.
function onKeydown(e: KeyboardEvent) {
  if (e.isComposing) return
  const mod = IS_MAC ? e.metaKey : e.ctrlKey
  if (mod && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 's') {
    e.preventDefault()
    ed.run('save')
  } else if (e.key === '?' && !isFormField(e.target) && !ed.gridFocused.value) {
    e.preventDefault()
    ed.helpOpen.value = true
  }
}

onMounted(() => {
  document.addEventListener('copy', onCopy)
  document.addEventListener('cut', onCut)
  document.addEventListener('paste', onPaste)
  window.addEventListener('keydown', onKeydown)
})
onBeforeUnmount(() => {
  document.removeEventListener('copy', onCopy)
  document.removeEventListener('cut', onCut)
  document.removeEventListener('paste', onPaste)
  window.removeEventListener('keydown', onKeydown)
})

// Toast auto-hide
let toastTimer: number | undefined
watch(
  () => ed.toast.value?.key,
  () => {
    window.clearTimeout(toastTimer)
    if (ed.toast.value) toastTimer = window.setTimeout(() => (ed.toast.value = null), 2200)
  },
)

function focusGrid() {
  grid.value?.focus()
}
</script>

<template>
  <div class="flex min-h-full flex-col bg-canvas text-sm text-ink">
    <AppHeader />

    <template v-if="!ed.isEmpty.value">
      <EditorToolbar ref="toolbar" @focus-grid="focusGrid" />
      <main class="flex flex-1 flex-wrap items-stretch gap-4 px-6 py-4">
        <FieldGrid ref="grid" class="min-w-0 flex-[999_1_640px]" @focus-search="toolbar?.focusSearch()" />
        <XsdPreview class="min-w-0 flex-[1_1_440px]" />
      </main>
      <StatusBar />
    </template>
    <EmptyState v-else />

    <ContextMenu @focus-grid="focusGrid" />
    <ShortcutsModal />
    <DocumentDrawer />
    <ImportDialog />

    <Transition
      enter-active-class="transition duration-150"
      enter-from-class="opacity-0 translate-y-2"
      leave-active-class="transition duration-150"
      leave-to-class="opacity-0"
    >
      <div
        v-if="ed.toast.value"
        :key="ed.toast.value.key"
        role="status"
        class="fixed bottom-14 left-1/2 z-50 -translate-x-1/2 rounded-md bg-ink px-4 py-2 text-[13px] text-white shadow-lg"
      >
        {{ ed.toast.value.text }}
      </div>
    </Transition>
  </div>
</template>
