<script setup lang="ts">
const props = defineProps<{
  seasons: Array<{ id: number; seasonNumber: number; name: string; posterUrl: string | null; episodeCount: number }>
  modelValue: number
}>()

const emit = defineEmits<{ 'update:modelValue': [seasonNumber: number] }>()

const { t } = useI18n()
const scrollRef = ref<HTMLElement | null>(null)
const { hasOverflow, isAtStart, isAtEnd, scroll } = useCarouselOverflow(scrollRef, {
  watchSource: () => props.seasons
})

function seasonLabel(seasonNumber: number): string {
  return t('tv.seasonNumber', { number: seasonNumber })
}

const selectedSeason = computed(
  () => props.seasons.find((s) => s.seasonNumber === props.modelValue) ?? props.seasons[0] ?? null
)

onMounted(() => {
  void nextTick(() => {
    scrollRef.value
      ?.querySelector<HTMLElement>('[aria-selected="true"]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
  })
})
</script>

<template>
  <div v-if="seasons.length > 1" class="group/carousel relative">
    <button
      v-if="hasOverflow && !isAtStart"
      type="button"
      :aria-label="t('common.scrollLeft')"
      class="absolute top-1/2 left-0 z-30 -translate-y-[calc(50%+22px)] flex size-10 items-center justify-center rounded-full bg-white/90 shadow-md pointer-events-none opacity-0 transition-[opacity,background-color] hover:bg-white focus-visible:pointer-events-auto focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 group-hover/carousel:pointer-events-auto group-hover/carousel:opacity-100 group-focus-within/carousel:pointer-events-auto group-focus-within/carousel:opacity-100 dark:bg-zinc-800/90 dark:hover:bg-zinc-800"
      @click="scroll(-1)"
    >
      <UIcon name="i-lucide-chevron-left" class="size-5 text-zinc-700 dark:text-zinc-300" />
    </button>

    <div
      ref="scrollRef"
      class="flex snap-x snap-mandatory scroll-px-2 overflow-x-auto overflow-y-hidden px-2 py-4 scrollbar-hide"
      role="tablist"
      :aria-label="t('tv.seasons')"
    >
      <button
        v-for="season in seasons"
        :key="season.id"
        type="button"
        role="tab"
        :aria-selected="modelValue === season.seasonNumber"
        :aria-label="seasonLabel(season.seasonNumber)"
        class="flex w-[calc(100%/2.15)] flex-none snap-start flex-col gap-2 me-[1.5%] text-left transition-opacity duration-200 hover:opacity-100 sm:w-[calc(100%/3.2)] md:w-[calc(100%/4.35)] lg:w-[calc(100%/5.49)] xl:w-[calc(100%/6.68)] 2xl:w-[calc(100%/7.91)]"
        :class="modelValue === season.seasonNumber ? 'opacity-100' : 'opacity-50 hover:opacity-90'"
        @click="emit('update:modelValue', season.seasonNumber)"
      >
        <span
          class="relative block overflow-hidden rounded-xl ring-2 transition-shadow duration-200 focus-visible:outline-none focus-visible:ring-amber-500"
          :class="
            modelValue === season.seasonNumber
              ? 'shadow-xl shadow-amber-500/40 ring-4 ring-amber-400'
              : 'ring-transparent hover:ring-zinc-400/60 dark:hover:ring-white/40'
          "
        >
          <img
            v-if="season.posterUrl"
            :src="season.posterUrl"
            :alt="seasonLabel(season.seasonNumber)"
            width="185"
            height="278"
            loading="lazy"
            decoding="async"
            class="aspect-[2/3] w-full object-cover"
          />
          <span
            v-else
            class="flex aspect-[2/3] w-full items-center justify-center bg-zinc-200 text-zinc-400 dark:bg-white/5 dark:text-zinc-500"
          >
            <UIcon name="i-lucide-tv" class="size-8" />
          </span>
          <span
            v-if="modelValue === season.seasonNumber"
            class="absolute top-2.5 right-2.5 flex items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1 text-xs font-extrabold shadow-md text-black"
          >
            <UIcon name="i-lucide-check" class="size-3" />
            {{ t('tv.selected') }}
          </span>
        </span>
        <span class="block">
          <span
            class="block truncate text-sm font-semibold"
            :class="modelValue === season.seasonNumber ? 'text-amber-600 dark:text-amber-400' : 'text-zinc-900 dark:text-white'"
          >
            {{ season.name || seasonLabel(season.seasonNumber) }}
          </span>
          <span class="block text-xs text-zinc-500 dark:text-zinc-400">
            {{ t('tv.episodeCount', { count: season.episodeCount }) }}
          </span>
        </span>
      </button>
    </div>

    <p v-if="selectedSeason" aria-live="polite" class="mt-3 text-sm text-zinc-500 dark:text-zinc-400">
      {{ t('tv.showing', { season: selectedSeason.name || seasonLabel(selectedSeason.seasonNumber), count: selectedSeason.episodeCount }) }}
    </p>

    <button
      v-if="hasOverflow && !isAtEnd"
      type="button"
      :aria-label="t('common.scrollRight')"
      class="absolute top-1/2 right-0 z-30 -translate-y-[calc(50%+22px)] flex size-10 items-center justify-center rounded-full bg-white/90 shadow-md pointer-events-none opacity-0 transition-[opacity,background-color] hover:bg-white focus-visible:pointer-events-auto focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 group-hover/carousel:pointer-events-auto group-hover/carousel:opacity-100 group-focus-within/carousel:pointer-events-auto group-focus-within/carousel:opacity-100 dark:bg-zinc-800/90 dark:hover:bg-zinc-800"
      @click="scroll(1)"
    >
      <UIcon name="i-lucide-chevron-right" class="size-5 text-zinc-700 dark:text-zinc-300" />
    </button>
  </div>
</template>

<style scoped>
.scrollbar-hide {
  -ms-overflow-style: none;
  scrollbar-width: none;
}
.scrollbar-hide::-webkit-scrollbar {
  display: none;
}
</style>
