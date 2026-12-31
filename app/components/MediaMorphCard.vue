<template>
  <div
    ref="cardRef"
    class="media-morph-card relative cursor-pointer rounded-xl focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2 focus-visible:outline-none focus-visible:ring-offset-white dark:focus-visible:ring-offset-zinc-900"
    role="button"
    tabindex="0"
    @mouseenter="armLogo"
    @mouseleave="handleMouseLeave"
    @focus="armLogo"
    @click="$emit('click')"
    @keydown.enter.prevent="$emit('click')"
    @keydown.space.prevent="$emit('click')"
  >
    <!-- Spacer reserves the poster slot and the title position. Its height
         is frozen at the resting width x 1.5 (measured below), so widening
         the wrapper on hover never changes the card height. -->
    <div class="aspect-2/3 w-full" :style="restHeightStyle" />

    <!-- The media element is the card itself: it fills the (widening)
         wrapper and crossfades from poster to backdrop. The border is
         inset, so growing never changes the box height. -->
    <div
      class="absolute top-0 left-0 aspect-2/3 w-full overflow-hidden rounded-xl border-2 border-transparent shadow-md group-hover/morph:border-amber-400 group-hover/morph:shadow-2xl group-focus-within/morph:border-amber-400 group-focus-within/morph:shadow-2xl"
      :style="restHeightStyle"
    >
      <img
        v-if="posterUrl"
        :src="posterUrl"
        :alt="title"
        class="absolute inset-0 h-full w-full object-cover transition-opacity duration-300 group-hover/morph:opacity-0 group-focus-within/morph:opacity-0 motion-reduce:transition-none"
        loading="lazy"
      />
      <img
        v-if="backdropSrc"
        :src="backdropSrc"
        :alt="title"
        class="absolute inset-0 h-full w-full object-cover opacity-0 transition-[opacity,transform] duration-500 ease-out group-hover/morph:scale-[1.04] group-hover/morph:opacity-100 group-focus-within/morph:scale-[1.04] group-focus-within/morph:opacity-100 motion-reduce:transition-none"
        loading="lazy"
      />
      <div v-else class="absolute inset-0 flex items-center justify-center bg-zinc-100 dark:bg-zinc-800">
        <UIcon name="i-lucide-film" class="size-12 text-zinc-400 dark:text-zinc-600" />
      </div>

      <div
        class="absolute inset-0 bg-linear-to-t from-black/90 via-black/55 to-black/15 opacity-0 transition-opacity duration-300 group-hover/morph:opacity-100 group-focus-within/morph:opacity-100 motion-reduce:transition-none"
      />

      <div class="absolute inset-x-0 top-0 flex items-center gap-2 p-2.5">
        <span
          class="flex items-center rounded-md px-2 py-0.5 text-xs font-semibold backdrop-blur-sm"
          :class="type === 'movie' ? 'bg-blue-500/80 text-white' : 'bg-purple-500/80 text-white'"
        >
          {{ type === 'movie' ? t('mediaCard.movie') : t('mediaCard.tv') }}
        </span>
        <span
          v-if="rating > 0"
          class="flex items-center gap-1 rounded-md bg-amber-500/90 px-2 py-0.5 text-xs font-bold text-black backdrop-blur-sm"
        >
          <UIcon name="i-lucide-star" class="size-3" />
          {{ rating.toFixed(1) }}
        </span>
        <InLibraryBadge v-if="inLibrary" class="ml-auto shrink-0" />
      </div>

      <div
        class="absolute inset-x-0 bottom-0 translate-y-1 p-4 pt-10 opacity-0 transition-[opacity,transform] duration-300 ease-out group-hover/morph:translate-y-0 group-hover/morph:opacity-100 group-focus-within/morph:translate-y-0 group-focus-within/morph:opacity-100 motion-reduce:transition-none"
      >
        <img
          v-if="displayLogo"
          :src="displayLogoSized"
          :alt="title"
          class="mb-2 block h-auto w-auto max-h-20 max-w-[85%] object-contain object-left drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)] sm:max-h-24"
          loading="lazy"
        />
        <h3 v-else class="mb-1 text-lg font-bold text-white">{{ title }}</h3>
        <p v-if="year" class="text-xs text-white/60">{{ year }}</p>
        <p v-if="overview" class="mt-1 line-clamp-3 text-xs leading-relaxed text-white/75">{{ overview }}</p>
      </div>
    </div>

    <div class="mt-2">
      <h3 class="line-clamp-1 text-sm font-semibold text-zinc-900 dark:text-white">{{ title }}</h3>
      <p v-if="year" class="mt-0.5 line-clamp-1 text-xs text-zinc-500 dark:text-zinc-400">{{ year }}</p>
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
    backdropUrl?: string | null
    logoUrl?: string | null
    year?: string
    rating?: number
    inLibrary?: boolean
  }>(),
  {
    backdropUrl: null,
    logoUrl: null,
    year: '',
    rating: 0,
    inLibrary: false
  }
)

defineEmits<{
  click: []
}>()

// Logos arrive with trending/recommendations payloads; for the other rows
// the logo is fetched only on the first hover/focus of this card.
const logoEnabled = ref(false)
const { logoUrl: fetchedLogo } = useMediaLogo(
  () => ({ type: props.type, id: props.id }),
  logoEnabled
)
const displayLogo = computed(() => props.logoUrl ?? fetchedLogo.value)

function armLogo() {
  logoEnabled.value = true
  isHovering.value = true
}

// TMDB image URLs are size-addressable; the hover preview is at most 520px
// wide and the logo at most 96px tall, so `original` (up to 3840px) is pure
// waste on slow connections.
function downsizeImageUrl(url: string | null, size: string): string | null {
  return url === null ? null : url.replace('/original/', `/${size}/`)
}

const backdropSrc = computed(() => downsizeImageUrl(props.backdropUrl ?? props.posterUrl, 'w780'))
const displayLogoSized = computed(() => downsizeImageUrl(displayLogo.value, 'w500'))

// Height freeze: the wrapper widens on hover, so the 2:3 aspect would
// stretch the card vertically too. Pin both the spacer and the media box
// to resting width x 1.5. Before the first measurement the aspect-2/3
// class gives the same height, so there is no flash. Measurements happen
// only when the card is at rest (not hovering) and after the width
// transition has settled - measuring mid-transition froze a wrong height
// whenever the viewport was resized while hovering.
const cardRef = ref<HTMLElement | null>(null)
const isHovering = ref(false)
const restWidth = ref(0)
const restHeightStyle = computed<Record<string, string> | undefined>(() =>
  restWidth.value > 0 ? { height: `${restWidth.value * 1.5}px` } : undefined
)

function measureRestWidth() {
  if (isHovering.value) return
  const width = cardRef.value?.clientWidth ?? 0
  if (width > 0) restWidth.value = width
}

let measureTimer: ReturnType<typeof setTimeout> | undefined
function scheduleMeasure(delayMs: number) {
  clearTimeout(measureTimer)
  measureTimer = setTimeout(measureRestWidth, delayMs)
}

function handleMouseLeave() {
  isHovering.value = false
  // Let the shrink transition finish before re-measuring the resting width.
  scheduleMeasure(350)
}

let resizeObserver: ResizeObserver | null = null
onMounted(() => {
  measureRestWidth()
  // Re-measure the resting width as soon as the layout settles after a
  // window resize (ResizeObserver fires immediately, unlike a debounced
  // window listener); measureRestWidth itself skips while hovering.
  if (cardRef.value !== null && typeof ResizeObserver !== 'undefined') {
    // Small settle delay so a resize during the shrink transition is not
    // measured mid-flight; measureRestWidth itself skips while hovering.
    resizeObserver = new ResizeObserver(() => scheduleMeasure(120))
    resizeObserver.observe(cardRef.value)
  }
})
onBeforeUnmount(() => {
  clearTimeout(measureTimer)
  resizeObserver?.disconnect()
})
</script>
