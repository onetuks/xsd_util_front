<script setup lang="ts">
import { computed } from 'vue'
import AppIcon, { type PATHS } from './AppIcon.vue'
import { labelOf, shortcutOf, type CommandId } from '../core/keymap'

const props = defineProps<{
  icon?: keyof typeof PATHS
  label?: string
  /** command whose label/shortcut are shown in the tooltip */
  command?: CommandId
  tooltip?: string
  disabled?: boolean
  active?: boolean
  danger?: boolean
  iconOnly?: boolean
}>()
defineEmits<{ click: [MouseEvent] }>()

const tipLabel = computed(() => props.tooltip ?? (props.command ? labelOf(props.command) : props.label))
const tipKey = computed(() => (props.command ? shortcutOf(props.command) : ''))
</script>

<template>
  <div class="group relative">
    <button
      type="button"
      :disabled="disabled"
      :aria-label="iconOnly ? tipLabel : undefined"
      :aria-pressed="active || undefined"
      class="flex h-9 items-center justify-center gap-1.5 rounded-md border text-[13px] disabled:cursor-not-allowed disabled:opacity-40"
      :class="[
        iconOnly ? 'w-9' : 'px-3',
        active ? 'border-accent bg-accent-soft text-accent' : 'border-control bg-white hover:bg-head',
        danger ? 'text-danger' : !active && 'text-ink',
      ]"
      @mousedown.prevent
      @click="$emit('click', $event)"
    >
      <AppIcon v-if="icon" :name="icon" />
      <span v-if="!iconOnly && label">{{ label }}</span>
      <slot />
    </button>
    <div
      v-if="tipLabel && (iconOnly || tipKey)"
      role="tooltip"
      class="pointer-events-none absolute top-[42px] left-1/2 z-30 hidden -translate-x-1/2 rounded-md bg-ink px-2.5 py-1.5 text-xs whitespace-nowrap text-white group-hover:block"
    >
      {{ tipLabel }}
      <span v-if="tipKey" class="ml-1 font-mono text-[#C9D3E0]">{{ tipKey }}</span>
    </div>
  </div>
</template>
