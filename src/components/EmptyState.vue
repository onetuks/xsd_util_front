<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useEditor } from '../composables/useEditor'
import { shortcutOf } from '../core/keymap'

const { gridFocused, run, helpOpen, drawer, importOpen } = useEditor()
const zone = ref<HTMLElement | null>(null)

onMounted(() => zone.value?.focus({ preventScroll: true }))

function onKeydown(e: KeyboardEvent) {
  const mod = e.ctrlKey || e.metaKey
  if (mod && e.key === 'Enter') {
    e.preventDefault()
    run('addSibling')
  } else if (e.key === '?') {
    e.preventDefault()
    helpOpen.value = true
  }
}
</script>

<template>
  <main class="flex flex-1 items-center justify-center px-6 py-12">
    <div
      ref="zone"
      tabindex="0"
      aria-label="붙여넣기 영역"
      class="flex w-full max-w-[720px] flex-col items-center gap-7 rounded-[14px] border-2 border-dashed border-[#C3CBD6] bg-white px-10 py-12 text-center outline-none focus:border-accent"
      @focus="gridFocused = true"
      @blur="gridFocused = false"
      @keydown="onKeydown"
    >
      <div class="flex flex-col gap-2">
        <h1 class="m-0 text-2xl font-bold">엑셀에서 필드명 열을 복사해 붙여넣으세요</h1>
        <p class="m-0 text-muted">
          이 영역을 클릭하고 <b class="font-mono text-ink">{{ shortcutOf('paste') }}</b>. 모든 필드가 레벨 1로 들어옵니다.
        </p>
      </div>

      <div class="flex w-full flex-wrap justify-center gap-4">
        <div class="flex flex-[1_1_180px] flex-col items-start gap-2.5 rounded-[10px] bg-head p-4 text-left">
          <div class="text-xs font-bold text-accent">1 · 엑셀에서 복사</div>
          <div class="w-full overflow-hidden rounded-md border border-control bg-white font-mono text-xs">
            <div class="border-b border-control bg-accent-soft px-2 py-1">HEADER</div>
            <div class="border-b border-control bg-accent-soft px-2 py-1">ORDER_NO</div>
            <div class="bg-accent-soft px-2 py-1">ORDER_DATE</div>
          </div>
        </div>
        <div class="flex flex-[1_1_180px] flex-col items-start gap-2.5 rounded-[10px] bg-head p-4 text-left">
          <div class="text-xs font-bold text-accent">2 · 붙여넣기</div>
          <div class="flex w-full flex-col gap-1 font-mono text-xs">
            <div class="rounded border border-line bg-white px-2 py-1">HEADER</div>
            <div class="rounded border border-line bg-white px-2 py-1">ORDER_NO</div>
            <div class="rounded border border-line bg-white px-2 py-1">ORDER_DATE</div>
          </div>
        </div>
        <div class="flex flex-[1_1_180px] flex-col items-start gap-2.5 rounded-[10px] bg-head p-4 text-left">
          <div class="text-xs font-bold text-accent">3 · Tab으로 계층 잡기</div>
          <div class="flex w-full flex-col gap-1 font-mono text-xs">
            <div class="rounded border border-line bg-white px-2 py-1">▾ HEADER</div>
            <div class="rounded border border-[#C9D7F5] bg-accent-soft py-1 pr-2 pl-7">ORDER_NO</div>
            <div class="rounded border border-[#C9D7F5] bg-accent-soft py-1 pr-2 pl-7">ORDER_DATE</div>
          </div>
        </div>
      </div>

      <div class="flex flex-wrap justify-center gap-2.5">
        <button type="button" class="h-10 rounded-md border border-control bg-white px-4 text-[13px] hover:bg-head" @click="run('addSibling')">
          직접 필드 추가 <span class="font-mono text-muted">{{ shortcutOf('addSibling') }}</span>
        </button>
        <button type="button" class="h-10 rounded-md border border-control bg-white px-4 text-[13px] hover:bg-head" @click="importOpen = true">
          기존 XSD 가져오기
        </button>
        <button type="button" class="h-10 rounded-md border border-control bg-white px-4 text-[13px] hover:bg-head" @click="drawer = 'documents'">
          저장된 문서 열기
        </button>
        <button type="button" class="h-10 rounded-md border border-control bg-white px-4 text-[13px] hover:bg-head" @click="helpOpen = true">
          단축키 보기 <span class="font-mono text-muted">?</span>
        </button>
      </div>
      <p class="m-0 text-xs text-muted">새 필드의 기본값: 타입 xsd:string · Occurrence 0..1</p>
    </div>
  </main>
</template>
