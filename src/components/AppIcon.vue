<script setup lang="ts">
const props = defineProps<{ name: keyof typeof PATHS; size?: number }>()
</script>

<script lang="ts">
export const PATHS = {
  plus: 'M8 3v10M3 8h10',
  child: 'M3 3v6h8M8 6l3 3-3 3',
  outdent: 'M2 3h12M7 6.5h7M7 9.5h7M2 13h12M5 6L2.5 8 5 10',
  indent: 'M2 3h12M7 6.5h7M7 9.5h7M2 13h12M2.5 6L5 8 2.5 10',
  up: 'M8 13V3M4 7l4-4 4 4',
  down: 'M8 3v10M4 9l4 4 4-4',
  undo: 'M5 4L2 7l3 3M2 7h8a4 4 0 010 8H7',
  redo: 'M11 4l3 3-3 3M14 7H6a4 4 0 000 8h3',
  search: 'M10.5 10.5L14 14M11.5 7a4.5 4.5 0 11-9 0 4.5 4.5 0 019 0z',
  close: 'M3 3l10 10M13 3L3 13',
  warn: 'M8 2l6.5 11.5h-13L8 2zM8 6.5v3.2M8 11.6v.4',
  chevron: 'M4 6l4 4 4-4',
} as const
</script>

<template>
  <svg
    :width="props.size ?? 16"
    :height="props.size ?? 16"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    stroke-width="1.5"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path :d="PATHS[props.name]" />
  </svg>
</template>
