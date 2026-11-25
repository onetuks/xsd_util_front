<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import AppIcon from './AppIcon.vue'
import { useEditor } from '../composables/useEditor'
import { COMMANDS, GROUPS, IS_MAC, shortcutOf, type CommandId } from '../core/keymap'

const { helpOpen } = useEditor()
const mac = ref(IS_MAC)
const closeBtn = ref<HTMLButtonElement | null>(null)
let returnFocus: HTMLElement | null = null

/** Help rows: merges pairs like 위/아래 into one line. */
const MERGE: [CommandId, CommandId, string][] = [
  ['moveUp', 'moveDown', '위 / 아래로 이동'],
  ['collapse', 'expand', '접기 / 펼치기'],
  ['copy', 'cut', '복사 / 잘라내기'],
  ['undo', 'redo', '실행 취소 / 다시 실행'],
]

const groups = computed(() =>
  GROUPS.map((g) => {
    const items: { label: string; key: string }[] = []
    const skip = new Set<CommandId>()
    for (const cmd of COMMANDS.filter((c) => c.group === g)) {
      if (skip.has(cmd.id)) continue
      const pair = MERGE.find((m) => m[0] === cmd.id)
      if (pair) {
        skip.add(pair[1])
        items.push({ label: pair[2], key: `${shortcutOf(pair[0], mac.value)} / ${shortcutOf(pair[1], mac.value)}` })
      } else items.push({ label: cmd.label, key: shortcutOf(cmd.id, mac.value) })
    }
    return { title: g, items }
  }),
)

watch(helpOpen, async (open) => {
  if (open) {
    returnFocus = document.activeElement as HTMLElement | null
    await nextTick()
    closeBtn.value?.focus()
  } else returnFocus?.focus({ preventScroll: true })
})

function close() {
  helpOpen.value = false
}
function onKey(e: KeyboardEvent) {
  e.stopPropagation()
  if (e.key === 'Escape') {
    e.preventDefault()
    close()
  }
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="helpOpen"
      class="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(20,23,28,0.55)] p-8"
      @mousedown.self="close"
      @keydown="onKey"
    >
      <div role="dialog" aria-modal="true" aria-labelledby="help-title" class="flex max-h-full w-full max-w-[880px] flex-col overflow-hidden rounded-xl bg-white shadow-[0_24px_60px_rgba(0,0,0,0.3)]">
        <div class="flex items-center justify-between gap-4 border-b border-line px-6 py-4">
          <div>
            <div id="help-title" class="text-lg font-bold">단축키</div>
            <div class="mt-0.5 text-xs text-muted">그리드에 포커스가 있을 때 동작합니다. 모든 동작은 툴바와 우클릭 메뉴로도 할 수 있습니다.</div>
          </div>
          <div class="flex items-center gap-3">
            <div role="group" aria-label="운영체제" class="flex overflow-hidden rounded-md border border-control">
              <button
                v-for="(os, i) in ['Windows', 'Mac']"
                :key="os"
                type="button"
                :aria-pressed="mac === (os === 'Mac')"
                class="h-8 px-3 text-xs"
                :class="[i > 0 && 'border-l border-control', mac === (os === 'Mac') ? 'bg-accent font-medium text-white' : 'bg-white text-ink-2 hover:bg-head']"
                @click="mac = os === 'Mac'"
              >
                {{ os }}
              </button>
            </div>
            <button
              ref="closeBtn"
              type="button"
              aria-label="닫기"
              class="flex size-9 items-center justify-center rounded-md border border-control bg-white hover:bg-head"
              @click="close"
            >
              <AppIcon name="close" :size="14" />
            </button>
          </div>
        </div>
        <div class="grid grid-cols-1 gap-x-8 gap-y-5 overflow-auto px-6 pt-5 pb-6 md:grid-cols-2">
          <div v-for="g in groups" :key="g.title" class="flex flex-col gap-0.5">
            <div class="mb-1.5 text-xs font-bold text-accent">{{ g.title }}</div>
            <div v-for="it in g.items" :key="it.label" class="flex min-h-[30px] items-center justify-between gap-3 border-b border-[#F0F2F5]">
              <span class="text-[13px]">{{ it.label }}</span>
              <kbd class="rounded-[5px] border border-b-2 border-[#DDE2E8] bg-[#F1F3F6] px-[7px] py-px font-mono text-xs whitespace-nowrap text-ink">{{ it.key }}</kbd>
            </div>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>
