<template>
  <article
    class="search-result-card group relative aspect-video cursor-pointer overflow-hidden rounded-xl bg-zinc-100 shadow-sm ring-1 ring-black/5 transition-[box-shadow,transform] duration-300 focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2 focus-visible:outline-none focus-visible:ring-offset-white hover:shadow-lg hover:ring-amber-500/60 motion-reduce:transition-none dark:bg-zinc-800 dark:ring-white/10 dark:hover:ring-amber-500/50"
    role="button"
    tabindex="0"
    @click="$emit('click')"
    @keydown.enter.prevent="$emit('click')"
    @keydown.space.prevent="$emit('click')"
  >
    <img
      v-if="backdropUrl ?? posterUrl"
      :src="backdropUrl ?? posterUrl ?? ''"
      :alt="title"
      class="absolute inset-0 h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04] motion-reduce:transition-none"
      loading="lazy"
    />
    <div v-else class="absolute inset-0 flex items-center justify-center bg-zinc-200 dark:bg-zinc-800">
      <UIcon name="i-lucide-film" class="size-12 text-zinc-400 dark:text-zinc-600" />
    </div>

    <div class="absolute inset-0 bg-linear-to-t from-black/90 via-black/40 to-black/20" />

    <!-- Meta row: type + rating stay visible while scanning -->
    <div class="absolute inset-x-0 top-0 flex items-center gap-2 p-2.5 sm:p-3">
      <span
        class="flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold backdrop-blur-sm"
        :class="type === 'movie' ? 'bg-blue-500/80 text-white' : 'bg-purple-500/80 text-white'"
      >
        {{ type === 'movie' ? t('mediaCard.movie') : t('mediaCard.tv') }}
      </span>
      <span
        v-if="rating > 0"
        class="flex items-center gap-1 rounded-md bg-amber-500/90 px-2 py-0.5 text-[11px] font-bold text-black backdrop-blur-sm"
      >
        <UIcon name="i-lucide-star" class="size-3" />
        {{ rating.toFixed(1) }}
      </span>
      <span v-if="year" class="text-xs font-medium text-white/70">{{ year }}</span>
      <InLibraryBadge v-if="inLibrary" class="ml-auto shrink-0" />
    </div>

    <!-- Overview slides up inside the fixed tile - no layout shift -->
    <div
      v-if="overview || hasGenres"
      class="absolute inset-x-0 bottom-0 max-h-0 overflow-hidden bg-black/45 backdrop-blur-[2px] opacity-0 transition-[max-height,opacity] duration-300 ease-out group-hover:max-h-32 group-hover:opacity-100 group-focus-within:max-h-32 group-focus-within:opacity-100 motion-reduce:transition-none"
    >
      <p v-if="overview" class="px-3 pt-2 pb-1 text-xs leading-relaxed text-white/85 sm:px-4">{{ overview }}</p>
      <div v-if="hasGenres" class="flex flex-wrap gap-1 px-3 pb-2 sm:px-4">
        <span
          v-for="g in topGenres"
          :key="g"
          class="rounded-md bg-white/15 px-1.5 py-0.5 text-[10px] font-medium text-white/90 backdrop-blur-sm"
        >
          {{ g }}
        </span>
      </div>
    </div>

    <div class="absolute inset-x-0 bottom-0 flex items-end gap-3 p-2.5 sm:p-3">
      <img
        v-if="posterUrl"
        :src="posterUrl"
        :alt="title"
        class="aspect-2/3 w-12 shrink-0 rounded-md object-cover ring-1 ring-white/25 shadow-md sm:w-14"
        loading="lazy"
      />
      <h3 class="min-w-0 flex-1 line-clamp-2 pb-0.5 text-sm font-semibold text-white drop-shadow-sm sm:text-base">
        {{ title }}
      </h3>
    </div>
  </article>
</template>

<script setup lang="ts">
const { t } = useI18n()

const props = withDefaults(
  defineProps<{
    id: number
    type: 'movie' | 'tv'
    title: string
    overview: string
    posterUrl: string | null
    backdropUrl?: string | null
    year?: string
    rating?: number
    inLibrary?: boolean
    genres?: string[]
  }>(),
  {
    backdropUrl: null,
    year: '',
    rating: 0,
    inLibrary: false,
    genres: () => []
  }
)

defineEmits<{
  click: []
}>()

const topGenres = computed(() => props.genres.slice(0, 3))
const hasGenres = computed(() => topGenres.value.length > 0)
</script>
