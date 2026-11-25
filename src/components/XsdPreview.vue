<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useEditor } from '../composables/useEditor'

const { xsd, selection, doc, showToast } = useEditor()
const scroller = ref<HTMLElement | null>(null)

/** Lines belonging to selected fields (the root is not highlighted). */
const highlighted = computed(() => {
  const set = new Set<number>()
  for (const id of selection) {
    if (id === doc.root.id) continue
    const r = xsd.value.ranges.get(id)
    if (!r) continue
    for (let i = r[0]; i <= r[1]; i++) set.add(i)
  }
  return set
})

watch(highlighted, async (set) => {
  if (!set.size) return
  await nextTick()
  const first = Math.min(...set)
  scroller.value?.querySelector(`[data-line="${first}"]`)?.scrollIntoView({ block: 'nearest' })
})

async function copy() {
  try {
    await navigator.clipboard.writeText(xsd.value.text)
    showToast('XSD를 클립보드에 복사했습니다')
  } catch {
    showToast('클립보드에 복사하지 못했습니다')
  }
}
</script>

<template>
  <section aria-label="XSD 미리보기" class="flex max-h-[calc(100vh-190px)] min-h-[420px] flex-col overflow-hidden rounded-[10px] bg-code">
    <div class="flex items-center justify-between gap-3 border-b border-code-line px-4 py-3">
      <div class="min-w-0 truncate font-bold text-white">
        XSD 미리보기 <span class="font-mono text-xs font-normal text-[#A9B2BE]">{{ xsd.fileName }}</span>
      </div>
      <button
        type="button"
        class="h-8 shrink-0 rounded-md border border-[#3A414B] px-3 text-xs text-[#E6EAF0] hover:bg-[#232831]"
        @click="copy"
      >
        클립보드 복사
      </button>
    </div>
    <div ref="scroller" class="min-h-0 flex-1 overflow-auto py-3 font-mono text-xs leading-5">
      <div
        v-for="(line, i) in xsd.lines"
        :key="i"
        :data-line="i"
        class="flex"
        :class="highlighted.has(i) ? 'bg-[rgba(76,130,240,0.18)] shadow-[inset_3px_0_0_#6E9BFF]' : ''"
      >
        <span class="w-10 flex-none pr-3 text-right text-[#6E7887] select-none">{{ i + 1 }}</span>
        <span class="pr-4 whitespace-pre text-[#D6DEE8]">{{ line.text }}</span>
      </div>
    </div>
  </section>
</template>
