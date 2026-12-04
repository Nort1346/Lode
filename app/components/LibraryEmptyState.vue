<template>
  <div
    class="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-300 px-6 py-16 text-center dark:border-white/10"
  >
    <UIcon :name="icon" class="size-9 text-zinc-400 dark:text-zinc-500" />
    <h2 class="mt-4 text-lg font-semibold text-zinc-900 dark:text-white">
      {{ title }}
    </h2>
    <p class="mt-1.5 max-w-md text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
      {{ description }}
    </p>
    <div v-if="$slots.default" class="mt-5">
      <slot />
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{
  icon: string
  title: string
  description: string
}>()
</script>
