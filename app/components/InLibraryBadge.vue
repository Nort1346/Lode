<template>
  <span
    v-if="variant === 'minimal'"
    class="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-emerald-500/80 text-white backdrop-blur-sm"
    :aria-label="t('browse.inLibrary')"
    :title="t('browse.inLibrary')"
  >
    <UIcon name="i-lucide-circle-check" class="size-3.5" />
  </span>
  <span
    v-else
    class="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-600 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-white shadow-md"
  >
    <UIcon name="i-lucide-circle-check" class="size-4" />
    {{ t('browse.inLibrary') }}
  </span>
</template>

<script setup lang="ts">
withDefaults(
  defineProps<{
    variant?: 'full' | 'minimal'
  }>(),
  {
    variant: 'full'
  }
)

const { t } = useI18n()
</script>
