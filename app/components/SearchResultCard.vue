<template>
  <article
    class="search-result-card group relative flex aspect-video cursor-pointer flex-col justify-between overflow-hidden rounded-xl bg-zinc-100 shadow-sm transition-shadow duration-300 focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:outline-none hover:shadow-lg hover:ring-2 hover:ring-amber-500/60"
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
    <!-- Below 900px (two columns) the rating pins to the right corner
         instead of crowding the type badge; from 900px up they sit side
         by side. -->
    <div class="relative z-10 flex items-center justify-between gap-2 p-2.5 min-[900px]:justify-start min-[900px]:p-3">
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
      <span v-if="year" class="hidden text-xs font-medium text-white/70 min-[900px]:inline">{{ year }}</span>
      <InLibraryBadge v-if="inLibrary" variant="minimal" class="ml-auto hidden shrink-0 lg:inline-flex" />
    </div>

    <!-- Logo sits on the official backdrop and is always visible -->
    <div class="relative z-10 flex min-h-0 flex-1 items-center justify-center px-4 py-2">
      <MediaLogo
        :id="id"
        :type="type"
        :alt="title"
        img-class="max-h-[80%] w-auto max-w-[88%] object-contain drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)] min-[900px]:max-h-[65%] min-[1280px]:max-h-[50%]"
        loading-class="h-1/3 w-2/3"
      />
    </div>

    <div class="relative z-10">
      <!-- Genres expand in flow above the title row, so the title stays
           pinned at the bottom and is never covered. Below 1280px the card
           is just logo + title; from 1280px up, genre chips appear on
           hover. -->
      <div
        v-if="hasGenres"
        class="hidden grid-rows-[0fr] transition-[grid-template-rows] duration-300 ease-out group-hover:grid-rows-[1fr] group-focus-within:grid-rows-[1fr] min-[1280px]:grid motion-reduce:transition-none"
      >
        <div class="min-h-0 overflow-hidden">
          <div class="flex flex-wrap gap-1 px-3 pb-1 sm:px-4">
            <span
              v-for="g in topGenres"
              :key="g"
              class="rounded-md bg-white/15 px-1.5 py-0.5 text-[10px] font-medium text-white/90 backdrop-blur-sm"
            >
              {{ g }}
            </span>
          </div>
        </div>
      </div>
      <h3 class="line-clamp-2 px-2.5 pb-2.5 text-sm font-semibold text-white drop-shadow-sm sm:px-3 sm:pb-3 sm:text-base">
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
