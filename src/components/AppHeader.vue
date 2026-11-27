<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useEditor } from '../composables/useEditor'
import { shortcutOf } from '../core/keymap'
import type { OutputKind } from '../core/types'

const { doc, xsd, isEmpty, run, setDocField, newDocument, showToast, server, serverBusy, isDirty, drawer, importOpen } = useEditor()

const name = ref(doc.name)
const namespace = ref(doc.namespace)
watch(() => doc.name, (v) => (name.value = v))
watch(() => doc.namespace, (v) => (namespace.value = v))

function backToHome() {
  drawer.value = null
  importOpen.value = false
  if (isEmpty.value) return
  newDocument()
}

function commitName() {
  const v = name.value.trim()
  if (v !== doc.name) setDocField('name', v)
}
function commitNamespace() {
  const v = namespace.value.trim()
  if (v !== doc.namespace) setDocField('namespace', v)
}
function setOutput(kind: OutputKind) {
  if (kind !== doc.output) setDocField('output', kind)
}

function hhmm(iso: string) {
  const t = new Date(iso)
  return `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`
}

const status = computed(() => {
  if (serverBusy.value) return { text: '서버에 저장 중…', tone: 'text-muted' }
  if (!server.value) return { text: isEmpty.value ? '' : '서버에 저장 안 됨', tone: 'text-[#B45309]' }
  if (isDirty.value) return { text: `v${server.value.latestVersionNo} 이후 변경됨`, tone: 'text-[#B45309]' }
  return { text: `서버 저장됨 · v${server.value.latestVersionNo} · ${hhmm(server.value.savedAt)}`, tone: 'text-muted' }
})

function download() {
  if (!doc.name) {
    showToast('이름을 먼저 입력해 주세요')
    return
  }
  const blob = new Blob([xsd.value.text], { type: 'application/xml;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = xsd.value.fileName
  a.click()
  URL.revokeObjectURL(url)
}
</script>

<template>
  <header class="flex flex-wrap items-center gap-4 border-b border-line bg-white px-6 py-3">
    <button type="button" class="flex cursor-pointer items-center gap-2.5 text-left" @click="backToHome">
      <img
        src="/app-icon.png"
        alt="XSD Util"
        class="size-8 rounded-lg border border-line/80 shadow-xs"
      />
      <div class="text-base font-bold">XSD Util</div>
    </button>
    <div class="flex items-center gap-1.5">
      <button
        type="button"
        class="h-9 rounded-md border border-control bg-white px-3 text-[13px] hover:bg-head"
        :class="drawer === 'documents' && 'border-accent bg-accent-soft text-accent'"
        @click="drawer = drawer === 'documents' ? null : 'documents'"
      >
        문서
      </button>
      <button
        type="button"
        class="h-9 rounded-md border border-control bg-white px-3 text-[13px] hover:bg-head"
        :class="importOpen && 'border-accent bg-accent-soft text-accent'"
        @click="importOpen = true"
      >
        XSD 가져오기
      </button>
    </div>
    <div class="h-6 w-px bg-line"></div>

    <div class="flex flex-1 flex-wrap items-center gap-3">
      <label class="flex items-center gap-2 text-[13px] text-muted">
        이름
        <input
          v-model="name"
          type="text"
          placeholder="예: ORDER_IF"
          spellcheck="false"
          class="h-9 w-36 rounded-md border border-control px-2.5 font-mono text-[13px] text-ink outline-none focus:border-accent"
          @change="commitName"
          @keydown.enter="($event.target as HTMLInputElement).blur()"
        />
      </label>
      <label class="flex items-center gap-2 text-[13px] text-muted">
        Namespace
        <input
          v-model="namespace"
          type="text"
          placeholder="urn:..."
          spellcheck="false"
          class="h-9 w-48 rounded-md border border-control px-2.5 font-mono text-[13px] text-ink outline-none focus:border-accent"
          @change="commitNamespace"
          @keydown.enter="($event.target as HTMLInputElement).blur()"
        />
      </label>
      <div role="group" aria-label="출력 형식" class="flex overflow-hidden rounded-md border border-control">
        <button
          v-for="(kind, i) in (['DT', 'MT'] as const)"
          :key="kind"
          type="button"
          :aria-pressed="doc.output === kind"
          :title="kind === 'MT' ? 'Message Type: 루트 element 포함 (CPI 매핑용)' : 'Data Type: complexType만 출력'"
          class="h-9 px-3.5 text-[13px]"
          :class="[
            i > 0 && 'border-l border-control',
            doc.output === kind ? 'bg-accent font-medium text-white' : 'bg-white text-muted hover:bg-head',
          ]"
          @click="setOutput(kind)"
        >
          {{ kind }}
        </button>
      </div>
    </div>

    <div class="flex items-center gap-2">
      <span class="text-xs" :class="status.tone">{{ status.text }}</span>
      <button
        v-if="server"
        type="button"
        class="h-9 rounded-md border border-control bg-white px-3 text-[13px] text-ink hover:bg-head"
        :class="drawer === 'versions' && 'border-accent bg-accent-soft text-accent'"
        @click="drawer = drawer === 'versions' ? null : 'versions'"
      >
        버전
      </button>
      <button
        type="button"
        class="h-9 rounded-md border border-control bg-white px-3.5 text-[13px] text-ink hover:bg-head"
        @click="run('save')"
      >
        서버 저장 <span class="text-muted">{{ shortcutOf('save') }}</span>
      </button>
      <button
        type="button"
        :disabled="isEmpty"
        class="h-9 rounded-md bg-accent px-4 text-[13px] font-medium text-white hover:bg-accent-dark disabled:cursor-not-allowed disabled:bg-[#C9D3E6]"
        @click="download"
      >
        .xsd 다운로드
      </button>
    </div>
  </header>
</template>
