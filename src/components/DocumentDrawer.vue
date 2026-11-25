<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import AppIcon from './AppIcon.vue'
import { useEditor } from '../composables/useEditor'
import { api, ApiError, type ChangeType, type DiffResult, type DocumentSummary, type VersionSummary } from '../api/client'

const { drawer, server, isDirty, openDocument, deleteDocument, restoreVersion, newDocument } = useEditor()

const docs = ref<DocumentSummary[]>([])
const versions = ref<VersionSummary[]>([])
const loading = ref(false)
const error = ref('')
const filter = ref('')

const diffFrom = ref<number | null>(null)
const diffTo = ref<number | null>(null)
const diff = ref<DiffResult | null>(null)
const diffError = ref('')
const diffLoading = ref(false)

const filtered = computed(() => {
  const q = filter.value.trim().toLowerCase()
  return q ? docs.value.filter((d) => d.name.toLowerCase().includes(q) || d.namespace.toLowerCase().includes(q)) : docs.value
})

async function load() {
  error.value = ''
  loading.value = true
  try {
    if (drawer.value === 'documents') docs.value = await api.listDocuments()
    else if (drawer.value === 'versions' && server.value) {
      versions.value = await api.listVersions(server.value.id)
      diffTo.value = versions.value[0]?.versionNo ?? null
      diffFrom.value = versions.value[1]?.versionNo ?? null
      diff.value = null
      diffError.value = ''
    }
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e)
  } finally {
    loading.value = false
  }
}
watch(drawer, (v) => v && load(), { immediate: true })

async function remove(d: DocumentSummary) {
  if (await deleteDocument(d.id, d.name)) docs.value = docs.value.filter((x) => x.id !== d.id)
}

function startNew() {
  newDocument()
  drawer.value = null
}

async function runDiff() {
  if (!server.value || diffFrom.value == null || diffTo.value == null) return
  diffLoading.value = true
  diffError.value = ''
  diff.value = null
  try {
    diff.value = await api.diff(server.value.id, diffFrom.value, diffTo.value)
  } catch (e) {
    diffError.value =
      e instanceof ApiError && e.notImplemented
        ? '버전 비교는 서버에서 아직 구현되지 않았습니다 (연습 과제 2: IdTreeDiffer).'
        : e instanceof Error
          ? e.message
          : String(e)
  } finally {
    diffLoading.value = false
  }
}

const TYPE_LABEL: Record<ChangeType, { text: string; cls: string }> = {
  ADDED: { text: '추가', cls: 'bg-[#E3F4E8] text-[#1E6B3A]' },
  REMOVED: { text: '삭제', cls: 'bg-[#FDECEA] text-danger' },
  MOVED: { text: '이동', cls: 'bg-accent-soft text-accent' },
  RENAMED: { text: '이름', cls: 'bg-[#F3EEFC] text-[#5B3BA6]' },
  OCCURRENCE_CHANGED: { text: 'Occ', cls: 'bg-[#FFF3E0] text-[#9A4A00]' },
  DESCRIPTION_CHANGED: { text: '설명', cls: 'bg-[#EEF1F5] text-ink-2' },
  ATTRIBUTES_CHANGED: { text: '속성', cls: 'bg-attr-soft text-attr' },
}

function when(iso: string) {
  const t = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())} ${pad(t.getHours())}:${pad(t.getMinutes())}`
}
</script>

<template>
  <Teleport to="body">
    <div v-if="drawer" class="fixed inset-0 z-40 bg-[rgba(20,23,28,0.25)]" @mousedown.self="drawer = null">
      <aside
        role="dialog"
        :aria-label="drawer === 'documents' ? '서버 문서' : '버전 기록'"
        class="absolute top-0 right-0 flex h-full w-[440px] max-w-full flex-col border-l border-line bg-white shadow-[0_0_40px_rgba(20,23,28,0.15)]"
        @keydown.esc="drawer = null"
      >
        <div class="flex items-center justify-between border-b border-line px-5 py-4">
          <div class="text-base font-bold">{{ drawer === 'documents' ? '서버 문서' : '버전 기록' }}</div>
          <button type="button" aria-label="닫기" class="flex size-9 items-center justify-center rounded-md hover:bg-head" @click="drawer = null">
            <AppIcon name="close" :size="14" />
          </button>
        </div>

        <div v-if="error" class="m-5 rounded-md bg-[#FDECEA] px-3 py-2 text-[13px] text-danger">{{ error }}</div>

        <!-- documents -->
        <template v-if="drawer === 'documents'">
          <div class="flex gap-2 px-5 pt-4">
            <input
              v-model="filter"
              type="search"
              placeholder="이름 · Namespace 검색"
              aria-label="문서 검색"
              class="h-9 min-w-0 flex-1 rounded-md border border-control px-2.5 text-[13px] outline-none focus:border-accent"
            />
            <button type="button" class="h-9 shrink-0 rounded-md bg-accent px-3 text-[13px] font-medium text-white hover:bg-accent-dark" @click="startNew">
              새 문서
            </button>
          </div>
          <div class="min-h-0 flex-1 overflow-auto px-3 py-3">
            <p v-if="loading" class="px-2 text-[13px] text-muted">불러오는 중…</p>
            <p v-else-if="!filtered.length && !error" class="px-2 text-[13px] text-muted">저장된 문서가 없습니다. 상단의 "서버 저장"으로 저장하세요.</p>
            <div
              v-for="d in filtered"
              :key="d.id"
              class="group flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-head"
              :class="server?.id === d.id && 'bg-accent-soft hover:bg-accent-soft'"
            >
              <button type="button" class="flex min-w-0 flex-1 flex-col items-start py-1 text-left" @click="openDocument(d.id)">
                <span class="flex w-full items-center gap-2">
                  <span class="truncate font-mono text-[13px] font-medium">{{ d.output }}_{{ d.name }}</span>
                  <span v-if="server?.id === d.id" class="shrink-0 rounded bg-accent px-1.5 text-[11px] text-white">열림{{ isDirty ? ' · 변경됨' : '' }}</span>
                </span>
                <span class="w-full truncate text-xs text-muted">
                  {{ d.namespace || '(namespace 없음)' }} · 필드 {{ d.fieldCount }} · v{{ d.latestVersionNo }} · {{ when(d.updatedAt) }}
                </span>
              </button>
              <button
                type="button"
                :aria-label="`${d.name} 삭제`"
                class="flex size-8 shrink-0 items-center justify-center rounded-md text-muted opacity-0 group-hover:opacity-100 hover:bg-white hover:text-danger focus:opacity-100"
                @click="remove(d)"
              >
                <AppIcon name="close" :size="12" />
              </button>
            </div>
          </div>
        </template>

        <!-- versions -->
        <template v-else-if="drawer === 'versions' && server">
          <div class="min-h-0 flex-1 overflow-auto">
            <div class="px-3 py-3">
              <p v-if="loading" class="px-2 text-[13px] text-muted">불러오는 중…</p>
              <div v-for="v in versions" :key="v.versionNo" class="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-head">
                <span class="w-9 shrink-0 font-mono text-[13px] font-medium">v{{ v.versionNo }}</span>
                <span class="flex min-w-0 flex-1 flex-col">
                  <span class="truncate text-[13px]">{{ v.message || (v.versionNo === server.latestVersionNo ? '최신' : '저장') }}</span>
                  <span class="text-xs text-muted">{{ when(v.createdAt) }} · 필드 {{ v.fieldCount }}</span>
                </span>
                <button
                  type="button"
                  class="h-8 shrink-0 rounded-md border border-control bg-white px-2.5 text-xs hover:bg-head"
                  @click="restoreVersion(v.versionNo)"
                >
                  불러오기
                </button>
              </div>
            </div>

            <div class="border-t border-line px-5 py-4">
              <div class="mb-2 text-[13px] font-bold">버전 비교</div>
              <div class="flex items-center gap-2 text-[13px]">
                <select v-model="diffFrom" aria-label="이전 버전" class="h-9 rounded-md border border-control px-2 font-mono text-[13px]">
                  <option v-for="v in versions" :key="v.versionNo" :value="v.versionNo">v{{ v.versionNo }}</option>
                </select>
                <span class="text-muted">→</span>
                <select v-model="diffTo" aria-label="이후 버전" class="h-9 rounded-md border border-control px-2 font-mono text-[13px]">
                  <option v-for="v in versions" :key="v.versionNo" :value="v.versionNo">v{{ v.versionNo }}</option>
                </select>
                <button
                  type="button"
                  :disabled="versions.length < 2 || diffLoading"
                  class="h-9 rounded-md bg-accent px-3 text-[13px] font-medium text-white hover:bg-accent-dark disabled:opacity-40"
                  @click="runDiff"
                >
                  비교
                </button>
              </div>
              <p v-if="versions.length < 2 && !loading" class="mt-2 text-xs text-muted">비교하려면 버전이 2개 이상 있어야 합니다.</p>
              <div v-if="diffError" class="mt-3 rounded-md bg-[#FFF7E6] px-3 py-2 text-[13px] text-[#9A4A00]">{{ diffError }}</div>
              <div v-if="diff" class="mt-3 flex flex-col gap-1.5">
                <div class="text-[13px] font-medium">{{ diff.summary }}</div>
                <div v-for="(c, i) in diff.changes" :key="i" class="flex items-start gap-2 text-[13px]">
                  <span class="mt-0.5 w-11 shrink-0 rounded px-1 text-center text-[11px] font-medium" :class="TYPE_LABEL[c.type].cls">
                    {{ TYPE_LABEL[c.type].text }}
                  </span>
                  <span class="min-w-0 flex-1">
                    <span class="font-mono">{{ c.path || '(루트)' }}</span>
                    <span v-if="c.before !== null || c.after !== null" class="block text-xs break-all text-muted">
                      {{ c.before || '∅' }} → {{ c.after || '∅' }}
                    </span>
                  </span>
                </div>
              </div>
            </div>
          </div>
        </template>
      </aside>
    </div>
  </Teleport>
</template>
