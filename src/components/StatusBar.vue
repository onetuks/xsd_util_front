<script setup lang="ts">
import { computed } from 'vue'
import { useEditor } from '../composables/useEditor'
import { shortcutOf } from '../core/keymap'

const { editing, gridFocused, selection, issues } = useEditor()

const mode = computed(() => (editing.value ? '편집 모드' : gridFocused.value ? '탐색 모드' : '대기'))

const hints = computed(() => {
  if (editing.value) {
    return [
      ['Enter', '확정'],
      ['Esc', '취소'],
      [shortcutOf('indent'), '확정 후 들이기'],
    ]
  }
  if (selection.size > 0) {
    return [
      [shortcutOf('indent'), '들이기'],
      [shortcutOf('outdent'), '내밀기'],
      [`${shortcutOf('moveUp')} ${shortcutOf('moveDown')}`, '이동'],
      [shortcutOf('copy'), '구조 복사'],
      ['F2', '편집'],
    ]
  }
  return [
    [shortcutOf('paste'), '엑셀에서 붙여넣기'],
    [shortcutOf('addSibling'), '필드 추가'],
  ]
})
</script>

<template>
  <footer class="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-white px-6 py-2 text-xs text-muted">
    <div class="flex flex-wrap items-center gap-3">
      <span class="rounded bg-[#EEF1F5] px-2 py-0.5 font-medium text-ink">{{ mode }}</span>
      <span v-if="selection.size">{{ selection.size }}개 행 선택</span>
      <span v-if="issues.size" class="font-medium text-[#B45309]">경고 {{ issues.size }}건</span>
      <span v-for="[key, label] in hints" :key="label">
        <b class="font-mono font-medium text-ink">{{ key }}</b> {{ label }}
      </span>
    </div>
    <span><b class="font-mono font-medium text-ink">?</b> 단축키 전체 보기</span>
  </footer>
</template>
