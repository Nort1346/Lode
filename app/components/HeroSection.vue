<script setup lang="ts">
import type { MediaCarouselItem, MediaItemType } from '~/types/media'

const props = withDefaults(
  defineProps<{
    trendingItems?: MediaCarouselItem[]
    tmdbId?: number | null
    tmdbType?: MediaItemType
    customLogoUrl?: string
    customBackgroundUrl?: string
    customTitle?: string
    customDescription?: string
  }>(),
  {
    trendingItems: () => [],
    tmdbId: null,
    tmdbType: 'movie',
    customLogoUrl: '',
    customBackgroundUrl: '',
    customTitle: '',
    customDescription: ''
  }
)

const { t, locale } = useI18n()
const { goToItem } = useGoToItem()

const heroCurrent = ref<MediaCarouselItem | null>(null)
const heroNext = ref<MediaCarouselItem | null>(null)
const heroOverview = ref<string>('')
const transitioning = ref(false)
const heroIntervalId = ref<ReturnType<typeof setInterval>>()
const heroRotationTimeout = ref<ReturnType<typeof setTimeout>>()
const currentZoomKey = ref(0)
const nextZoomKey = ref(0)
const textVisible = ref(true)

// ── Display resolution: custom props always take precedence over fetched data ──
function firstValue(...values: Array<string | null | undefined>): string {
  for (const value of values) {
    if (value !== null && value !== undefined && value !== '') return value
  }
  return ''
}

const displayLogo = computed(() => firstValue(props.customLogoUrl, heroCurrent.value?.logoUrl))
const displayBackground = computed(() =>
  firstValue(props.customBackgroundUrl, heroCurrent.value?.backdropUrl, heroCurrent.value?.posterUrl)
)
const displayTitle = computed(() => firstValue(props.customTitle, heroCurrent.value?.title))
const displayDescription = computed(() =>
  firstValue(props.customDescription, heroOverview.value, heroCurrent.value?.overview)
)
const heroVisible = computed(
  () =>
    heroCurrent.value !== null ||
    props.customTitle !== '' ||
    props.customDescription !== '' ||
    props.customLogoUrl !== '' ||
    props.customBackgroundUrl !== ''
)
// An image is rendered only once its URL is in loadedUrls, so a slide swap
// can never paint the previous item's logo or an empty backdrop frame.
const loadedUrls = reactive(new Set<string>())
const currentBackdropLoaded = computed(() => displayBackground.value !== '' && loadedUrls.has(displayBackground.value))
const currentLogoLoaded = computed(() => displayLogo.value !== '' && loadedUrls.has(displayLogo.value))
const nextBackdropUrl = computed(() => {
  const next = heroNext.value
  if (next === null) return ''
  if (next.backdropUrl !== null && next.backdropUrl !== '') return next.backdropUrl
  if (next.posterUrl !== null && next.posterUrl !== '') return next.posterUrl
  return ''
})
const nextBackdropLoaded = computed(() => nextBackdropUrl.value !== '' && loadedUrls.has(nextBackdropUrl.value))
const navigable = computed(() => heroCurrent.value !== null)
const heroIndex = computed(() =>
  props.trendingItems.findIndex((i) => i.id === heroCurrent.value?.id && i.type === heroCurrent.value?.type)
)
// Rotation and dots share the same window: picking from the full list could
// land on a slide with no dot to highlight.
const heroRotationItems = computed(() => (props.tmdbId === null ? props.trendingItems.slice(0, 10) : []))
const heroDots = heroRotationItems

// ── Single-item TMDB mode (tmdbId) ──
let singleRequestId = 0

async function fetchTmdbItem(id: number, type: MediaItemType): Promise<MediaCarouselItem | null> {
  const endpoint = type === 'movie' ? `/api/browse/movie/${id}` : `/api/browse/tv/${id}`
  const data = await $fetch<{ movie?: Record<string, unknown>; show?: Record<string, unknown> }>(endpoint, {
    query: { locale: locale.value }
  })
  const item = data.movie ?? data.show
  if (!item) return null
  return {
    id: item.id as number,
    type,
    title: (item.title ?? item.name ?? '') as string,
    overview: (item.overview ?? '') as string,
    posterUrl: (item.posterUrl ?? null) as string | null,
    backdropUrl: (item.backdropUrl ?? null) as string | null,
    logoUrl: null,
    year: ((item.releaseDate ?? item.firstAirDate ?? '') as string).slice(0, 4),
    rating: (item.rating ?? 0) as number,
    inLibrary: false
  }
}

function stopHeroRotation() {
  if (heroIntervalId.value) {
    clearInterval(heroIntervalId.value)
    heroIntervalId.value = undefined
  }
  if (heroRotationTimeout.value) {
    clearTimeout(heroRotationTimeout.value)
    heroRotationTimeout.value = undefined
  }
}

function loadSingleItem() {
  if (props.tmdbId === null) return
  // Single mode takes over: stop rotation and any in-flight transition
  transitionRequestId++
  stopHeroRotation()
  heroNext.value = null
  transitioning.value = false
  textVisible.value = true
  const rid = ++singleRequestId
  fetchTmdbItem(props.tmdbId, props.tmdbType)
    .then((item) => {
      if (rid === singleRequestId) heroCurrent.value = item
    })
    .catch(() => {
      if (rid === singleRequestId) heroCurrent.value = null
    })
}

// Re-fetch when the id, type or locale changes so all hero text re-localizes live
watch([() => props.tmdbId, () => props.tmdbType, () => locale.value], () => {
  loadSingleItem()
})

let transitionRequestId = 0

function advanceTo(item: MediaCarouselItem) {
  if (item === heroCurrent.value || transitioning.value) return
  const rid = ++transitionRequestId
  stopHeroRotation()
  heroNext.value = item
  // Keep the current slide fully visible until the next backdrop and logo
  // are actually loaded, then crossfade. The timeout only guards against a
  // broken image stalling the rotation forever; the readiness gate in the
  // template still hides anything that is not loaded yet.
  const nextBackdrop = item.backdropUrl ?? item.posterUrl
  const ready = Promise.all([ensureImageLoaded(nextBackdrop), ensureImageLoaded(item.logoUrl)])
  // Short wait: the swap happens regardless after this, so a slow backdrop
  // should not stall the rotation for seconds.
  const timeout = new Promise<void>((resolve) => setTimeout(resolve, 1200))
  void Promise.race([ready, timeout]).then(() => {
    if (rid !== transitionRequestId) return
    transitioning.value = true
    textVisible.value = false
    nextZoomKey.value++
    heroRotationTimeout.value = setTimeout(() => {
      if (rid !== transitionRequestId) return
      heroCurrent.value = heroNext.value
      heroNext.value = null
      currentZoomKey.value++
      textVisible.value = true
      transitioning.value = false
      startHeroRotation()
    }, 1400)
  })
}

function selectHero(index: number) {
  const item = heroDots.value[index]
  if (item === undefined) return
  advanceTo(item)
}

function pauseHeroRotation() {
  if (heroIntervalId.value) {
    clearInterval(heroIntervalId.value)
    heroIntervalId.value = undefined
  }
}

function resumeHeroRotation() {
  if (props.tmdbId === null && heroCurrent.value !== null && heroRotationItems.value.length > 0) {
    startHeroRotation()
  }
}

function startHeroRotation() {
  if (heroIntervalId.value) clearInterval(heroIntervalId.value)
  heroIntervalId.value = setInterval(() => {
    const items = heroRotationItems.value
    if (items.length === 0) return
    const currentIdx = items.findIndex(
      (i) => i.id === heroCurrent.value?.id && i.type === heroCurrent.value?.type
    )
    const next = items[(currentIdx + 1) % items.length]
    if (next) advanceTo(next)
  }, 8000)
}

async function initHero() {
  if (heroCurrent.value !== null) return

  if (props.tmdbId !== null) {
    loadSingleItem()
    return
  }

  const items = heroRotationItems.value
  if (items.length === 0) return
  heroCurrent.value = items[Math.floor(Math.random() * items.length)] ?? null
  startHeroRotation()
}

watch(() => props.trendingItems, initHero)
onMounted(initHero)

// Swap in the localized trending item when the source list refreshes (e.g. locale change)
watch(
  () => props.trendingItems,
  (items) => {
    if (props.tmdbId !== null) return
    const current = heroCurrent.value
    if (!current || items.length === 0) return
    const matched = items.find((i) => i.id === current.id && i.type === current.type)
    if (matched) {
      heroCurrent.value = matched
    }
  }
)

// Only the latest rotation/locale may write the overview - the hero swaps items every 8s
let overviewRequestId = 0

watch(
  [heroCurrent, () => locale.value],
  async ([item]) => {
    if (!item) return
    // Single TMDB mode: the item fetch already provides a localized overview
    if (props.tmdbId !== null) return
    if (props.customDescription !== '') return
    // Clear stale-locale text while the localized overview loads
    heroOverview.value = ''
    const id = ++overviewRequestId
    try {
      const endpoint = item.type === 'movie' ? `/api/browse/movie/${item.id}` : `/api/browse/tv/${item.id}`
      const data = await $fetch<{ movie?: { overview: string }; show?: { overview: string } }>(endpoint, {
        query: { locale: locale.value }
      })
      if (id !== overviewRequestId) return
      heroOverview.value = (data.movie ?? data.show)?.overview ?? item.overview
    } catch {
      if (id !== overviewRequestId) return
      heroOverview.value = item.overview
    }
  },
  { immediate: true }
)

// Warm the browser cache for upcoming slides so the crossfade and the logo
// never wait on the network. Only the first few slides: preloading the
// whole trending list would compete with the carousel below. Loads are
// cached by URL and tracked in loadedUrls; this runs identically in the web
// app and in the installed PWA (same client code, browser image cache).
const imageLoadPromises = new Map<string, Promise<boolean>>()

function ensureImageLoaded(url: string | null | undefined): Promise<boolean> {
  if (url === null || url === undefined || url === '') return Promise.resolve(false)
  const cached = imageLoadPromises.get(url)
  if (cached !== undefined) return cached
  const promise = new Promise<boolean>((resolve) => {
    const img = new Image()
    img.onload = () => {
      loadedUrls.add(url)
      resolve(true)
    }
    img.onerror = () => resolve(false)
    img.src = url
  })
  imageLoadPromises.set(url, promise)
  return promise
}

function preloadImage(url: string | null | undefined) {
  if (url !== null && url !== undefined && url !== '') void ensureImageLoaded(url)
}

watch(
  displayBackground,
  (url) => {
    if (url !== '') void ensureImageLoaded(url)
  },
  { immediate: true }
)
watch(
  displayLogo,
  (url) => {
    if (url !== '') void ensureImageLoaded(url)
  },
  { immediate: true }
)

watch(
  () => props.trendingItems,
  (items) => {
    for (const item of items.slice(0, 6)) {
      preloadImage(item.backdropUrl ?? item.posterUrl)
      preloadImage(item.logoUrl)
    }
  }
)

watch(heroCurrent, (item) => {
  if (!item) return
  const next = heroRotationItems.value[(heroIndex.value + 1) % Math.max(heroRotationItems.value.length, 1)]
  preloadImage(next?.backdropUrl ?? next?.posterUrl)
  preloadImage(next?.logoUrl)
})

useHead(() => {
  const links: Array<{ rel: 'preload'; as: 'image'; href: string; fetchpriority: 'high' }> = []
  if (displayBackground.value !== '') {
    links.push({ rel: 'preload', as: 'image', href: displayBackground.value, fetchpriority: 'high' })
  }
  if (displayLogo.value !== '') {
    links.push({ rel: 'preload', as: 'image', href: displayLogo.value, fetchpriority: 'high' })
  }
  return links.length > 0 ? { link: links } : {}
})

function handleHeroClick() {
  if (heroCurrent.value) goToItem(heroCurrent.value)
}

function onVisibilityChange() {
  // setInterval is throttled in background tabs; restart the cycle when the
  // tab comes back so the hero does not sit on one slide for minutes.
  if (document.visibilityState === 'visible') resumeHeroRotation()
}

onMounted(() => {
  document.addEventListener('visibilitychange', onVisibilityChange)
})

onUnmounted(() => {
  transitionRequestId++
  stopHeroRotation()
  document.removeEventListener('visibilitychange', onVisibilityChange)
})
</script>

<template>
  <div
    v-if="heroVisible"
    class="relative w-full max-w-none h-[54svh] min-h-[380px] overflow-hidden sm:h-[64svh] sm:min-h-[440px] lg:h-[80svh] lg:min-h-[520px] lg:max-h-[900px]"
    :class="navigable ? 'cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500' : ''"
    :role="navigable ? 'button' : undefined"
    :tabindex="navigable ? 0 : undefined"
    :aria-label="navigable ? displayTitle : undefined"
    @click="handleHeroClick"
    @keydown.enter.prevent="handleHeroClick"
    @keydown.space.prevent="handleHeroClick"
  >
    <!-- Placeholder while the current backdrop is still loading: reserves the
         hero's space and shimmers instead of flashing an empty frame -->
    <div
      v-if="displayBackground && !currentBackdropLoaded"
      aria-hidden="true"
      class="hero-placeholder absolute inset-0 w-full h-full"
    >
      <div class="hero-placeholder-shimmer absolute inset-0" />
    </div>
    <!-- Current image (static when a custom background is provided) -->
    <img
      v-if="displayBackground && currentBackdropLoaded"
      :key="`current-${currentZoomKey}`"
      :src="displayBackground"
      :alt="displayTitle"
      width="1280"
      height="720"
      loading="eager"
      class="hero-backdrop-in absolute inset-0 w-full h-full object-cover"
      :class="customBackgroundUrl ? '' : 'hero-zoom-current'"
    />
    <!-- Next image (fading in, only once it is actually loaded) -->
    <img
      v-if="heroNext && transitioning && !customBackgroundUrl && nextBackdropLoaded"
      :key="`next-${nextZoomKey}`"
      :src="nextBackdropUrl"
      :alt="heroNext.title"
      width="1280"
      height="720"
      class="absolute inset-0 w-full h-full object-cover hero-zoom-next"
    />
    <div class="absolute inset-0 bg-linear-to-t from-black/65 via-black/15 to-transparent dark:from-black/85 dark:via-black/20" />
    <div class="absolute inset-0 bg-linear-to-r from-black/35 to-transparent dark:from-black/50" />

    <div
      class="absolute inset-0 flex items-end p-6 sm:p-8 md:p-10 hero-text"
      :class="textVisible ? 'hero-text-visible' : 'hero-text-hidden'"
    >
      <div class="max-w-xl drop-shadow-[0_2px_12px_rgba(0,0,0,0.45)] xl:max-w-2xl">
        <img
          v-if="displayLogo && currentLogoLoaded"
          :src="displayLogo"
          :alt="displayTitle"
          width="640"
          height="160"
          loading="eager"
          fetchpriority="high"
          decoding="async"
          class="logo-in mb-3 block h-auto w-auto max-h-16 max-w-full object-contain object-left drop-shadow-lg sm:max-h-20 md:max-h-24 xl:max-h-28 2xl:max-h-32"
        />
        <h2 v-else-if="displayTitle" class="text-2xl sm:text-3xl md:text-4xl font-bold text-white mb-2">
          {{ displayTitle }}
          <span v-if="heroCurrent?.year" class="text-lg sm:text-xl font-normal text-white/60 ml-2">
            {{ heroCurrent.year }}
          </span>
        </h2>
        <div v-if="heroCurrent" class="flex items-center gap-2 mb-2">
          <span
            class="flex items-center rounded-md px-2 py-0.5 text-xs font-semibold backdrop-blur-sm"
            :class="heroCurrent.type === 'movie' ? 'bg-blue-500/80 text-white' : 'bg-purple-500/80 text-white'"
          >
            {{ heroCurrent.type === 'movie' ? t('mediaCard.movie') : t('mediaCard.tv') }}
          </span>
          <span
            v-if="heroCurrent.rating > 0"
            class="flex items-center gap-1 rounded-md bg-amber-500/90 px-2 py-0.5 text-xs font-bold text-black backdrop-blur-sm"
          >
            <UIcon name="i-lucide-star" class="size-3" />
            {{ heroCurrent.rating.toFixed(1) }}
          </span>
        </div>
        <p v-if="displayDescription" class="text-sm sm:text-base text-white/70 line-clamp-2 sm:line-clamp-3 mb-4">
          {{ displayDescription }}
        </p>
        <UButton
          v-if="navigable"
          :label="t('dashboard.heroCTA')"
          icon="i-lucide-play"
          size="lg"
          class="font-extrabold"
          @pointerenter="pauseHeroRotation"
          @pointerleave="resumeHeroRotation"
          @focusin="pauseHeroRotation"
          @focusout="resumeHeroRotation"
          @click.stop="handleHeroClick"
        />
      </div>
    </div>

    <div
      v-if="heroDots.length > 1"
      class="absolute right-6 bottom-6 z-10 flex items-center gap-1.5 sm:right-10"
      @click.stop
      @pointerenter="pauseHeroRotation"
      @pointerleave="resumeHeroRotation"
      @focusin="pauseHeroRotation"
      @focusout="resumeHeroRotation"
    >
      <button
        v-for="(item, index) in heroDots"
        :key="`${item.type}-${item.id}`"
        type="button"
        :aria-label="item.title"
        :aria-current="index === heroIndex ? 'true' : undefined"
        class="flex h-8 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
        @click="selectHero(index)"
      >
        <span
          class="h-2.5 shrink-0 rounded-full transition-all duration-500 ease-out"
          :class="index === heroIndex ? 'w-7 bg-amber-400' : 'w-2.5 bg-white/40 hover:bg-white/70'"
        />
      </button>
    </div>
  </div>
</template>

<style scoped>
.hero-placeholder {
  background: linear-gradient(135deg, #27272a, #09090b 60%, #27272a);
}

.hero-placeholder-shimmer {
  background: linear-gradient(
    100deg,
    transparent 30%,
    rgba(255, 255, 255, 0.08) 50%,
    transparent 70%
  );
  background-size: 200% 100%;
  animation: hero-shimmer 1.6s ease-in-out infinite;
}

.hero-backdrop-in {
  animation: hero-backdrop-in 0.6s ease-out;
}

@keyframes hero-shimmer {
  from {
    background-position: 200% 0;
  }
  to {
    background-position: -200% 0;
  }
}

@keyframes hero-backdrop-in {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

@media (prefers-reduced-motion: reduce) {
  .hero-placeholder-shimmer,
  .hero-backdrop-in {
    animation: none;
  }
}

.hero-zoom-current {
  animation: hero-zoom-slow 8s linear forwards;
  transform-origin: center center;
}
.hero-zoom-next {
  animation: hero-zoom-fade-in 1.4s ease-out forwards;
  transform-origin: center center;
}
.hero-text {
  transition:
    opacity 0.6s ease-in-out,
    transform 0.6s ease-in-out;
}
.hero-text-visible {
  opacity: 1;
  transform: translateY(0);
}
.hero-text-hidden {
  opacity: 0;
  transform: translateY(12px);
}

@keyframes hero-zoom-slow {
  0% {
    transform: scale(1);
  }
  100% {
    transform: scale(1.08);
  }
}

@keyframes hero-zoom-fade-in {
  0% {
    opacity: 0;
    transform: scale(1.08);
  }
  40% {
    opacity: 1;
  }
  100% {
    opacity: 1;
    transform: scale(1);
  }
}
</style>
