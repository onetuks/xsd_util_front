<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import AppIcon from './AppIcon.vue'
import { useEditor } from '../composables/useEditor'
import { JDBC_PRESETS, type AttrPreset } from '../core/presets'
import { api } from '../api/client'
import { buildIndex } from '../core/tree'
import type { AttrMode, FieldAttr } from '../core/types'

const emit = defineEmits<{ done: [] }>()
const { doc, targetIds, applyAttrs, jdbcPanelOpen } = useEditor()

const targets = computed(() => {
  const index = buildIndex(doc.root)
  return targetIds()
    .filter((id) => id !== doc.root.id)
    .map((id) => index.get(id)?.node)
    .filter((n): n is NonNullable<typeof n> => !!n)
})

const presets = ref<AttrPreset[]>(JDBC_PRESETS)
const checked = reactive<Record<string, boolean>>({})
api
  .listPresets()
  .then((list) => {
    if (list.length) presets.value = list.map((p) => ({ id: String(p.id), name: p.name, value: p.value, desc: p.description ?? '' }))
  })
  .catch(() => {
    /* server unavailable: built-in presets */
  })
const custom = ref<{ name: string; value: string }[]>([])
const mode = ref<AttrMode>('fixed')
const MODES: { id: AttrMode; label: string }[] = [
  { id: 'declare', label: '선언만' },
  { id: 'fixed', label: 'fixed' },
  { id: 'default', label: 'default' },
]
const panel = ref<HTMLElement | null>(null)

const attrs = computed<FieldAttr[]>(() => [
  ...presets.value.filter((p) => checked[p.id]).map((p) => ({ name: p.name, value: p.value, mode: mode.value })),
  ...custom.value
    .filter((c) => c.name.trim())
    .map((c) => ({ name: c.name.trim(), value: c.value, mode: mode.value })),
])

const targetLabel = computed(() => {
  const names = targets.value.map((n) => n.name || '(이름 없음)')
  return names.length > 4 ? `${names.slice(0, 4).join(', ')} 외 ${names.length - 4}개` : names.join(', ')
})

function close() {
  jdbcPanelOpen.value = false
  emit('done')
}
function apply() {
  if (!attrs.value.length || !targets.value.length) return
  applyAttrs(attrs.value)
  close()
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') close()
}
function onDocDown(e: MouseEvent) {
  const t = e.target as HTMLElement
  if (panel.value?.contains(t)) return
  if (t.closest('[data-jdbc-toggle]')) return
  close()
}
onMounted(() => {
  window.addEventListener('keydown', onKey)
  window.setTimeout(() => document.addEventListener('mousedown', onDocDown))
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  document.removeEventListener('mousedown', onDocDown)
})
</script>

<template>
  <div
    ref="panel"
    role="dialog"
    aria-label="JDBC 속성 적용"
    class="flex w-[400px] flex-col rounded-[10px] border border-control bg-white shadow-[0_16px_40px_rgba(20,23,28,0.2)]"
  >
    <div class="border-b border-line px-4 pt-3.5 pb-2.5">
      <div class="font-bold">JDBC 속성 적용</div>
      <div class="mt-0.5 text-xs text-muted">
        <template v-if="targets.length">선택한 {{ targets.length }}개 필드 · <span class="font-mono">{{ targetLabel }}</span></template>
        <template v-else>속성을 넣을 필드를 먼저 선택하세요</template>
      </div>
    </div>

    <div class="flex flex-col gap-1.5 px-4 py-3">
      <div class="text-xs font-medium text-muted">프리셋</div>
      <label
        v-for="p in presets"
        :key="p.id"
        class="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg border px-2.5"
        :class="checked[p.id] ? 'border-[#9DB6EA] bg-[#F3F7FE]' : 'border-line bg-white'"
      >
        <input v-model="checked[p.id]" type="checkbox" class="size-4 accent-accent" />
        <span class="flex flex-1 flex-col">
          <span class="font-mono text-[13px]">{{ p.name }}="{{ p.value }}"</span>
          <span class="text-xs text-muted">{{ p.desc }}</span>
        </span>
      </label>

      <div v-for="(c, i) in custom" :key="i" class="flex items-center gap-2">
        <input
          v-model="c.name"
          placeholder="속성명"
          spellcheck="false"
          aria-label="속성명"
          class="h-9 w-0 flex-1 rounded-md border border-control px-2 font-mono text-[13px] outline-none focus:border-accent"
        />
        <input
          v-model="c.value"
          placeholder="값"
          spellcheck="false"
          aria-label="속성값"
          class="h-9 w-0 flex-1 rounded-md border border-control px-2 font-mono text-[13px] outline-none focus:border-accent"
        />
        <button type="button" aria-label="속성 행 삭제" class="flex size-9 items-center justify-center rounded-md text-muted hover:bg-head" @click="custom.splice(i, 1)">
          <AppIcon name="close" :size="12" />
        </button>
      </div>
      <button type="button" class="h-8 self-start px-1 text-[13px] text-accent hover:text-accent-dark" @click="custom.push({ name: '', value: '' })">
        + 사용자 정의 속성 추가
      </button>
    </div>

    <div class="flex flex-col gap-1.5 px-4 pb-3">
      <div class="text-xs font-medium text-muted">값 처리</div>
      <div role="group" aria-label="값 처리" class="flex w-fit overflow-hidden rounded-md border border-control">
        <button
          v-for="(m, i) in MODES"
          :key="m.id"
          type="button"
          :aria-pressed="mode === m.id"
          class="h-8 px-3.5 text-xs"
          :class="[i > 0 && 'border-l border-control', mode === m.id ? 'bg-accent font-medium text-white' : 'bg-white text-ink-2 hover:bg-head']"
          @click="mode = m.id"
        >
          {{ m.label }}
        </button>
      </div>
      <p class="text-xs text-muted">
        {{ mode === 'declare' ? '속성만 선언합니다. 값은 매핑에서 넣습니다.' : mode === 'fixed' ? '값을 고정합니다 (fixed).' : '값이 없을 때 쓸 기본값을 지정합니다 (default).' }}
      </p>
    </div>

    <div class="flex items-center justify-end gap-2 border-t border-line px-4 py-3">
      <button type="button" class="h-9 rounded-md border border-control bg-white px-3.5 text-[13px] hover:bg-head" @click="close">취소</button>
      <button
        type="button"
        :disabled="!attrs.length || !targets.length"
        class="h-9 rounded-md bg-accent px-3.5 text-[13px] font-medium text-white hover:bg-accent-dark disabled:cursor-not-allowed disabled:opacity-40"
        @click="apply"
      >
        {{ targets.length }}개 필드에 적용
      </button>
    </div>
  </div>
</template>
