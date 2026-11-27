<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import AppIcon from './AppIcon.vue'
import { normalizeContent, useEditor } from '../composables/useEditor'
import { api, ApiError, type DocumentContent } from '../api/client'
import { flatten, validate } from '../core/tree'
import type { FlatRow } from '../core/types'

const { importOpen, isDirty, isEmpty, loadImported } = useEditor()

type Source = 'file' | 'text'
const source = ref<Source>('file')
const file = ref<File | null>(null)
const text = ref('')
const busy = ref(false)
const result = ref<DocumentContent | null>(null)
const failure = ref<{ kind: 'todo' | 'bad' | 'offline' | 'other'; title: string; detail: string } | null>(null)
const dragOver = ref(false)
const windowDrag = ref(false)

const fileInput = ref<HTMLInputElement | null>(null)
const closeBtn = ref<HTMLButtonElement | null>(null)
let returnFocus: HTMLElement | null = null

const MAX_BYTES = 5 * 1024 * 1024
const ACCEPT = /\.(xsd|xml)$/i

const canConvert = computed(() => !busy.value && (source.value === 'file' ? !!file.value : text.value.trim().length > 0))

// ------------------------------------------------------------ open / close
watch(importOpen, async (open) => {
  if (open) {
    returnFocus = document.activeElement as HTMLElement | null
    await nextTick()
    closeBtn.value?.focus()
  } else {
    returnFocus?.focus({ preventScroll: true })
  }
})

function close() {
  importOpen.value = false
}

function reset() {
  result.value = null
  failure.value = null
}

function onKey(e: KeyboardEvent) {
  e.stopPropagation()
  if (e.key === 'Escape') {
    e.preventDefault()
    close()
  }
}

// ------------------------------------------------------------ file selection
function pickFile(f: File | undefined | null) {
  if (!f) return
  reset()
  if (!ACCEPT.test(f.name)) {
    failure.value = { kind: 'bad', title: '.xsd 또는 .xml 파일만 가져올 수 있습니다', detail: f.name }
    return
  }
  if (f.size > MAX_BYTES) {
    failure.value = { kind: 'bad', title: '파일이 너무 큽니다', detail: `${formatSize(f.size)} · 최대 5MB` }
    return
  }
  source.value = 'file'
  file.value = f
}

function onFileInput(e: Event) {
  const input = e.target as HTMLInputElement
  pickFile(input.files?.[0])
  input.value = ''
}

function onDrop(e: DragEvent) {
  dragOver.value = false
  pickFile(e.dataTransfer?.files?.[0])
}

// Dropping an XSD anywhere on the page opens this dialog with the file.
function hasFiles(e: DragEvent) {
  return !!e.dataTransfer && [...e.dataTransfer.types].includes('Files')
}
function onWindowDragOver(e: DragEvent) {
  if (!hasFiles(e)) return
  e.preventDefault()
  windowDrag.value = !importOpen.value
}
function onWindowDragLeave(e: DragEvent) {
  if (!e.relatedTarget) windowDrag.value = false
}
function onWindowDrop(e: DragEvent) {
  if (!hasFiles(e)) return
  e.preventDefault()
  windowDrag.value = false
  if (importOpen.value) return // the drop zone inside the dialog handles it
  importOpen.value = true
  pickFile(e.dataTransfer?.files?.[0])
}
onMounted(() => {
  window.addEventListener('dragover', onWindowDragOver)
  window.addEventListener('dragleave', onWindowDragLeave)
  window.addEventListener('drop', onWindowDrop)
})
onBeforeUnmount(() => {
  window.removeEventListener('dragover', onWindowDragOver)
  window.removeEventListener('dragleave', onWindowDragLeave)
  window.removeEventListener('drop', onWindowDrop)
})

// ------------------------------------------------------------ convert
async function convert() {
  if (!canConvert.value) return
  reset()
  busy.value = true
  try {
    const raw = source.value === 'file' ? await api.importXsdFile(file.value!) : await api.importXsd(text.value)
    result.value = normalizeContent(raw)
  } catch (e) {
    failure.value = describe(e)
  } finally {
    busy.value = false
  }
}

function describe(e: unknown): NonNullable<typeof failure.value> {
  if (e instanceof ApiError) {
    if (e.notImplemented)
      return {
        kind: 'todo',
        title: '서버의 XSD 변환기가 아직 구현되지 않았습니다',
        detail: 'xsd_util_back 의 DomXsdImporter (연습 과제 1)를 구현한 뒤 다시 시도하세요. ./gradlew practiceTest 로 먼저 확인할 수 있습니다.',
      }
    if (e.offline) return { kind: 'offline', title: '서버에 연결하지 못했습니다', detail: '백엔드(xsd_util_back)가 실행 중인지 확인하세요.' }
    if (e.status === 400) return { kind: 'bad', title: 'XSD를 해석하지 못했습니다', detail: e.message }
    return { kind: 'other', title: `변환에 실패했습니다 (${e.status})`, detail: e.message }
  }
  return { kind: 'other', title: '변환에 실패했습니다', detail: e instanceof Error ? e.message : String(e) }
}

function load() {
  if (result.value && loadImported(result.value)) {
    close()
    file.value = null
    text.value = ''
    reset()
  }
}

function onTextKey(e: KeyboardEvent) {
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
    e.preventDefault()
    void convert()
  }
}

// ------------------------------------------------------------ preview
const PREVIEW_LIMIT = 300
const rows = computed<FlatRow[]>(() => (result.value ? flatten(result.value.root, true).slice(1) : []))
const stats = computed(() => {
  const list = rows.value
  return {
    fields: list.length,
    depth: list.reduce((m, r) => Math.max(m, r.level), 0),
    attrs: list.reduce((s, r) => s + r.node.attrs.length, 0),
    descs: list.filter((r) => r.node.desc).length,
    issues: result.value ? validate(result.value.root).size : 0,
  }
})
const typeName = computed(() => `DT_${result.value?.name || 'UNNAMED'}`)
const messageName = computed(() => `MT_${result.value?.name || 'UNNAMED'}`)

function formatSize(bytes: number) {
  return bytes < 1024 ? `${bytes} B` : bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

const FAIL_STYLE = {
  todo: 'border-[#F3D19C] bg-[#FFF7E6] text-[#7A3E00]',
  bad: 'border-[#F5C2BE] bg-[#FDECEA] text-danger',
  offline: 'border-control bg-head text-ink-2',
  other: 'border-[#F5C2BE] bg-[#FDECEA] text-danger',
} as const
</script>

<template>
  <Teleport to="body">
    <!-- drop anywhere hint -->
    <div
      v-if="windowDrag"
      class="pointer-events-none w-max-[1200px] fixed inset-0 z-[60] flex items-center justify-center bg-[rgba(36,87,197,0.08)] p-8"
    >
      <div class="rounded-xl border-2 border-dashed border-accent bg-white px-8 py-6 text-center shadow-lg">
        <div class="text-base font-bold text-accent">XSD 파일을 놓으면 가져옵니다</div>
        <div class="mt-1 text-xs text-muted">.xsd · .xml · 최대 5MB</div>
      </div>
    </div>

    <div
      v-if="importOpen"
      class="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(20,23,28,0.55)] p-6"
      @mousedown.self="close"
      @keydown="onKey"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-title"
        class="flex max-h-full w-full flex-col overflow-hidden rounded-xl bg-white shadow-[0_24px_60px_rgba(0,0,0,0.3)] transition-[max-width] duration-200"
        :class="result ? 'max-w-[1140px]' : 'max-w-[900px]'"
      >
        <!-- header -->
        <div class="flex items-center justify-between gap-4 border-b border-line px-6 py-4">
          <div>
            <div id="import-title" class="text-lg font-bold">XSD 가져오기</div>
            <div class="mt-0.5 text-xs text-muted">기존 XSD를 서버에서 편집기 구조로 변환합니다. 결과를 확인한 뒤 불러옵니다.</div>
          </div>
          <button
            ref="closeBtn"
            type="button"
            aria-label="닫기"
            class="flex size-9 shrink-0 items-center justify-center rounded-md border border-control bg-white hover:bg-head"
            @click="close"
          >
            <AppIcon name="close" :size="14" />
          </button>
        </div>

        <div class="min-h-0 flex-1 overflow-auto px-6 py-5">
          <!-- source tabs -->
          <div role="tablist" aria-label="가져올 방법" class="mb-3 flex w-fit overflow-hidden rounded-md border border-control">
            <button
              v-for="(s, i) in (['file', 'text'] as const)"
              :key="s"
              type="button"
              role="tab"
              :aria-selected="source === s"
              class="h-9 px-4 text-[13px]"
              :class="[i > 0 && 'border-l border-control', source === s ? 'bg-accent font-medium text-white' : 'bg-white text-ink-2 hover:bg-head']"
              @click="source = s; reset()"
            >
              {{ s === 'file' ? '파일' : '텍스트 붙여넣기' }}
            </button>
          </div>

          <!-- file -->
          <div v-if="source === 'file'">
            <div
              v-if="!file"
              role="button"
              tabindex="0"
              aria-label="XSD 파일 선택"
              class="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-[10px] border-2 border-dashed px-6 py-10 text-center outline-none focus-visible:border-accent"
              :class="dragOver ? 'border-accent bg-accent-soft' : 'border-[#C3CBD6] bg-head hover:border-accent'"
              @click="fileInput?.click()"
              @keydown.enter.prevent="fileInput?.click()"
              @keydown.space.prevent="fileInput?.click()"
              @dragover.prevent="dragOver = true"
              @dragleave="dragOver = false"
              @drop.prevent.stop="onDrop"
            >
              <div class="text-[15px] font-bold">XSD 파일을 끌어다 놓거나 클릭해서 선택하세요</div>
              <div class="text-xs text-muted">.xsd · .xml · 최대 5MB · 파일의 인코딩(UTF-8, EUC-KR 등)은 서버가 판단합니다</div>
            </div>
            <div v-else class="flex items-center gap-3 rounded-[10px] border border-line bg-head px-4 py-3">
              <div class="flex size-10 shrink-0 items-center justify-center rounded-md bg-white font-mono text-[11px] font-medium text-accent">XSD</div>
              <div class="min-w-0 flex-1">
                <div class="truncate font-mono text-[13px] font-medium">{{ file.name }}</div>
                <div class="text-xs text-muted">{{ formatSize(file.size) }}</div>
              </div>
              <button type="button" class="h-8 rounded-md border border-control bg-white px-3 text-xs hover:bg-head" @click="fileInput?.click()">
                다른 파일
              </button>
              <button
                type="button"
                aria-label="파일 선택 취소"
                class="flex size-8 items-center justify-center rounded-md text-muted hover:bg-white hover:text-ink"
                @click="file = null; reset()"
              >
                <AppIcon name="close" :size="12" />
              </button>
            </div>
            <input ref="fileInput" type="file" accept=".xsd,.xml,text/xml,application/xml" class="hidden" aria-hidden="true" tabindex="-1" @change="onFileInput" />
          </div>

          <!-- text -->
          <div v-else>
            <label for="xsd-text" class="sr-only">XSD 텍스트</label>
            <textarea
              id="xsd-text"
              v-model="text"
              spellcheck="false"
              placeholder='<?xml version="1.0" encoding="UTF-8"?>&#10;<xsd:schema xmlns:xsd="http://www.w3.org/2001/XMLSchema" ...>'
              class="min-h-44 w-full resize-y rounded-[10px] border border-control bg-white p-3 font-mono text-xs leading-5 outline-none focus:border-accent"
              :class="result ? 'h-44' : 'h-80'"
              @input="reset()"
              @keydown="onTextKey"
            ></textarea>
            <div class="mt-1 flex items-center justify-between gap-2 text-xs text-muted">
              <span>ESR에서 복사한 XSD나 다른 도구의 XSD를 그대로 붙여넣으세요.</span>
              <span>{{ text.length.toLocaleString() }}자 · <b class="font-mono">Ctrl+Enter</b> 변환</span>
            </div>
          </div>

          <div class="mt-4 flex justify-end">
            <button
              type="button"
              :disabled="!canConvert"
              class="h-9 rounded-md bg-ink px-4 text-[13px] font-medium text-white hover:bg-[#2A2F37] disabled:cursor-not-allowed disabled:opacity-40"
              @click="convert"
            >
              {{ busy ? '변환 중…' : result ? '다시 변환' : '변환' }}
            </button>
          </div>

          <!-- failure -->
          <div v-if="failure" role="alert" class="mt-4 rounded-lg border px-4 py-3" :class="FAIL_STYLE[failure.kind]">
            <div class="text-[13px] font-bold">{{ failure.title }}</div>
            <div class="mt-1 text-xs break-all whitespace-pre-line">{{ failure.detail }}</div>
          </div>

          <!-- result -->
          <div v-if="result" class="mt-4 flex flex-col gap-3">
            <div class="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-lg border border-line px-4 py-3">
              <div class="flex items-center gap-2">
                <span class="rounded bg-accent px-1.5 py-0.5 text-[11px] font-bold text-white">{{ result.output }}</span>
                <span class="font-mono text-[13px] font-medium">{{ result.output === 'MT' ? messageName : typeName }}</span>
              </div>
              <div class="min-w-0 truncate font-mono text-xs text-muted">{{ result.namespace || '(namespace 없음)' }}</div>
              <div class="ml-auto flex flex-wrap gap-x-4 text-xs text-ink-2">
                <span>필드 <b>{{ stats.fields }}</b></span>
                <span>최대 레벨 <b>{{ stats.depth }}</b></span>
                <span>속성 <b>{{ stats.attrs }}</b></span>
                <span>설명 <b>{{ stats.descs }}</b></span>
                <span v-if="stats.issues" class="font-medium text-[#B45309]">경고 {{ stats.issues }}</span>
              </div>
            </div>

            <div class="max-h-[320px] overflow-auto rounded-lg border border-line">
              <div class="sticky top-0 grid grid-cols-[minmax(200px,1.4fr)_120px_minmax(120px,1fr)_150px] border-b border-line bg-head px-3 py-2 text-xs font-medium text-muted">
                <div>필드명</div>
                <div>Occurrence</div>
                <div>Description</div>
                <div>속성</div>
              </div>
              <p v-if="!rows.length" class="px-3 py-4 text-[13px] text-muted">필드가 없습니다.</p>
              <div
                v-for="(r, i) in rows.slice(0, PREVIEW_LIMIT)"
                :key="i"
                class="grid grid-cols-[minmax(200px,1.4fr)_120px_minmax(120px,1fr)_150px] items-center border-b border-line-soft px-3 py-1.5 text-[13px]"
              >
                <div class="truncate font-mono" :style="{ paddingLeft: `${(r.level - 1) * 18}px` }" :class="{ 'font-medium': r.node.children.length > 0 }">
                  <span class="mr-1 text-[11px] text-muted">{{ r.node.children.length ? '▾' : '·' }}</span>{{ r.node.name || '(이름 없음)' }}
                </div>
                <div class="font-mono text-xs">{{ r.node.occ }}</div>
                <div class="truncate text-ink-2">{{ r.node.desc }}</div>
                <div class="flex flex-wrap gap-1">
                  <span v-for="a in r.node.attrs" :key="a.name" class="rounded bg-attr-soft px-1.5 py-px font-mono text-[11px] text-attr">{{ a.name }}</span>
                </div>
              </div>
              <p v-if="rows.length > PREVIEW_LIMIT" class="px-3 py-2 text-xs text-muted">… 외 {{ rows.length - PREVIEW_LIMIT }}개 필드 (불러오면 모두 보입니다)</p>
            </div>
          </div>
        </div>

        <!-- footer -->
        <div class="flex items-center justify-between gap-3 border-t border-line px-6 py-3">
          <span class="text-xs" :class="result && isDirty && !isEmpty ? 'text-[#B45309]' : 'text-muted'">
            {{
              result
                ? isDirty && !isEmpty
                  ? '불러오면 현재 편집 중인 내용(저장하지 않은 변경 포함)을 대체합니다'
                  : '불러온 문서는 아직 서버에 저장되지 않은 새 문서입니다'
                : ''
            }}
          </span>
          <div class="flex shrink-0 gap-2">
            <button type="button" class="h-9 rounded-md border border-control bg-white px-3.5 text-[13px] hover:bg-head" @click="close">취소</button>
            <button
              type="button"
              :disabled="!result"
              class="h-9 rounded-md bg-accent px-4 text-[13px] font-medium text-white hover:bg-accent-dark disabled:cursor-not-allowed disabled:opacity-40"
              @click="load"
            >
              편집기로 불러오기
            </button>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>
