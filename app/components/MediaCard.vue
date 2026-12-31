<template>
  <div
    ref="cardRef"
    class="media-card group relative cursor-pointer rounded-xl focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2 focus-visible:outline-none focus-visible:ring-offset-white dark:focus-visible:ring-offset-zinc-900"
    role="button"
    tabindex="0"
    @mousemove="handleMouseMove"
    @mouseleave="handleMouseLeave"
    @click="$emit('click')"
    @keydown.enter.prevent="$emit('click')"
    @keydown.space.prevent="$emit('click')"
  >
    <div class="poster-wrapper relative aspect-2/3 overflow-hidden rounded-xl">
      <img
        v-if="posterUrl"
        :src="posterUrl"
        :alt="title"
        class="h-full w-full object-cover transition-transform duration-300 group-hover:scale-110 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
        loading="lazy"
      />
      <div v-else class="flex h-full w-full items-center justify-center bg-zinc-100 dark:bg-zinc-800">
        <UIcon name="i-lucide-film" class="size-12 text-zinc-400 dark:text-zinc-600" />
      </div>

      <div
        class="absolute inset-0 bg-linear-to-t from-black/80 via-transparent to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100"
      />

      <div
        v-if="rating > 0"
        class="absolute top-2 right-2 flex items-center gap-1 rounded-md bg-amber-500/90 px-2 py-0.5 text-xs font-bold text-black backdrop-blur-sm"
      >
        <UIcon name="i-lucide-star" class="size-3" />
        {{ rating.toFixed(1) }}
      </div>

      <span
        v-if="showTypeBadge"
        class="absolute top-2 left-2 flex items-center rounded-md px-2 py-0.5 text-xs font-semibold backdrop-blur-sm"
        :class="type === 'movie' ? 'bg-blue-500/80 text-white' : 'bg-purple-500/80 text-white'"
      >
        {{ type === 'movie' ? t('mediaCard.movie') : t('mediaCard.tv') }}
      </span>

      <InLibraryBadge
        v-if="inLibrary"
        class="absolute bottom-2 left-2 right-2 justify-center opacity-100 transition-opacity duration-200 group-hover:opacity-0"
      />

      <div
        v-if="hasGenres"
        class="absolute inset-x-0 bottom-0 flex flex-wrap justify-center gap-1 p-3 opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-within:opacity-100"
      >
        <span
          v-for="g in topGenres"
          :key="g"
          class="rounded-md bg-white/20 px-1.5 py-0.5 text-[10px] font-medium text-white/90 backdrop-blur-sm"
        >
          {{ g }}
        </span>
      </div>
    </div>

    <!-- Fixed height (title + optional year row) so carousel arrows can
         centre on the poster alone via a constant offset. -->
    <div class="mt-2 min-h-[46px]">
      <h3 class="line-clamp-1 text-sm font-semibold text-zinc-900 dark:text-white">{{ title }}</h3>
      <p v-if="subtitle || year" class="mt-0.5 line-clamp-1 text-xs text-zinc-500 dark:text-zinc-400">
        {{ subtitle || year }}
      </p>
    </div>
  </div>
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
    year?: string
    subtitle?: string
    rating?: number
    inLibrary?: boolean
    genres?: string[]
    showTypeBadge?: boolean
    tilt?: boolean
  }>(),
  {
    year: '',
    subtitle: '',
    rating: 0,
    inLibrary: false,
    genres: () => [],
    showTypeBadge: true,
    tilt: true
  }
)

defineEmits<{
  click: []
}>()

const topGenres = computed(() => props.genres.slice(0, 3))
const hasGenres = computed(() => topGenres.value.length > 0)

const cardRef = ref<HTMLElement | null>(null)

// One pending mousemove per animation frame: writing transform on every
// event fought with the TransitionGroup FLIP move and the CSS transition,
// making the tilt lag behind the cursor.
let rafId = 0
let pendingEvent: MouseEvent | null = null

function applyTilt(e: MouseEvent) {
  const card = cardRef.value
  if (card === null) return

  const rect = card.getBoundingClientRect()
  const rotateX = ((e.clientY - rect.top - rect.height / 2) / (rect.height / 2)) * -8
  const rotateY = ((e.clientX - rect.left - rect.width / 2) / (rect.width / 2)) * 8

  // Track the cursor directly; the transition is restored on mouseleave so
  // the reset still eases back instead of snapping.
  card.style.transition = 'none'
  card.style.transform = `perspective(800px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) scale3d(1.05, 1.05, 1.05)`
}

function handleMouseMove(e: MouseEvent) {
  if (!props.tilt) return
  pendingEvent = e
  if (rafId !== 0) return
  rafId = requestAnimationFrame(() => {
    rafId = 0
    if (pendingEvent !== null) {
      applyTilt(pendingEvent)
      pendingEvent = null
    }
  })
}

function handleMouseLeave() {
  if (!props.tilt) return
  const card = cardRef.value
  if (card === null) return
  if (rafId !== 0) {
    cancelAnimationFrame(rafId)
    rafId = 0
    pendingEvent = null
  }
  // Ease the reset back, but only for this one write: a permanent
  // transition-transform on the root would make Vue's TransitionGroup FLIP
  // move wait on it and slide cards diagonally through their neighbours
  // whenever the list changes.
  card.style.transition =
    window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'none' : 'transform 200ms ease-out'
  card.style.transform = 'perspective(800px) rotateX(0deg) rotateY(0deg) scale3d(1, 1, 1)'
  window.setTimeout(() => {
    card.style.transition = ''
  }, 200)
}
</script>

<style scoped>
.media-card {
  transform-style: preserve-3d;
}
</style>
