<template>
  <div>
    <div ref="sentinelRef" class="h-px" aria-hidden="true" />

    <!-- Pinned while scrolling: flush at the viewport top on desktop (top-0);
         under the app header on mobile (measured offset). Top padding (pt-5)
         and margins are CONSTANT in resting and stuck states so the bar height
         never changes (no scroll jump when it pins/unpins); -mt-* cancels the
         default layout padding (p-4 / lg:p-6) so the resting position sits
         tight against the content edge. Frosted background/border appear only
         once stuck. -->
    <!-- v-reveal 'fade' variant: pure opacity entrance (no transform on the
         sticky element); fades the whole bar in as one unit on page load -->
    <div
      v-reveal="'fade'"
      class="sticky z-30 -mx-4 -mt-4 border-b border-transparent px-4 pt-5 transition-[background-color,border-color] duration-200 motion-reduce:transition-none lg:-mx-6 lg:-mt-6 lg:top-0 lg:mb-3 lg:px-6 lg:pb-3"
      :class="stuck ? 'border-zinc-200/70 bg-white/80 backdrop-blur-md dark:border-white/8 dark:bg-zinc-900/80' : ''"
      :style="barTopStyle"
    >
      <div class="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div class="flex min-w-0 flex-1 gap-3">
          <div class="relative min-w-0 flex-1 overflow-visible" data-autocomplete>
            <!-- h-11 on the base: Nuxt UI's xl size sets no height class
                 (padding + line-box only = 40px); this pins the input to the
                 same 44px as the filter button and segmented track -->
            <UInput
              v-model="searchParams.q"
              :placeholder="t('browse.searchPlaceholder')"
              icon="i-lucide-search"
              size="xl"
              :ui="{ base: 'h-11' }"
              class="w-full"
              @focus="onSearchFocus"
              @blur="onSearchBlur"
              @keydown.escape="isOpen = false"
              @keydown.enter="close"
            />
            <!-- <768px suggestion dropdown. On coarse-pointer devices
                 (phones) it additionally requires the virtual keyboard to be
                 open - swiping it away (input stays focused) or blurring the
                 input hides the hints again. Narrow desktop windows are not
                 gated on it: they have no virtual keyboard -->
            <Transition name="suggestions-fade">
              <div
                v-if="isOpen && suggestions.length > 0 && isSuggestionMobile && (!isCoarsePointer || keyboardVisible)"
                class="absolute top-full left-0 right-0 z-50 mt-1 rounded-lg border border-zinc-200 bg-white shadow-lg dark:border-zinc-700 dark:bg-zinc-800"
              >
                <button
                  v-for="item in suggestions"
                  :key="`${item.type}-${item.id}`"
                  class="flex w-full items-center gap-3 px-3 py-2 text-left transition-colors hover:bg-zinc-100 dark:hover:bg-zinc-700"
                  @click="selectSuggestion(item)"
                >
                  <img
                    v-if="item.posterUrl"
                    :src="item.posterUrl"
                    :alt="item.title"
                    class="h-10 w-7 rounded object-cover"
                  />
                  <div v-else class="h-10 w-7 rounded bg-zinc-200 dark:bg-zinc-700" />
                  <div class="min-w-0 flex-1">
                    <AutocompleteItemTitle :text="item.title" />
                    <p class="text-xs text-zinc-500 dark:text-zinc-400">
                      {{ item.type === 'movie' ? t('browse.searchMovies') : t('browse.searchTv') }}
                      <span v-if="item.year"> · {{ item.year }}</span>
                    </p>
                  </div>
                </button>
              </div>
            </Transition>
          </div>
          <!-- Persistently visible on phones (no appear-on-stick animation);
               tapping expands/collapses the options panel below -->
          <button
            v-if="isPhoneBar"
            type="button"
            class="flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-sm font-medium text-zinc-700 transition-colors duration-150 hover:bg-zinc-100 motion-reduce:transition-none dark:border-white/10 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-white/5"
            :aria-expanded="filterOpen"
            :aria-controls="filterPanelId"
            :aria-label="t('browse.filters')"
            @click="filterOpen = !filterOpen"
          >
            <UIcon name="i-lucide-sliders-horizontal" class="size-4" />
            {{ t('browse.filters') }}
            <span
              v-if="searchParams.genres.length > 0"
              class="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-500 px-1 text-[9px] font-bold text-white"
            >
              {{ searchParams.genres.length }}
            </span>
            <UIcon
              name="i-lucide-chevron-down"
              class="size-4 text-zinc-400 transition-transform duration-200 motion-reduce:transition-none dark:text-zinc-500"
              :class="filterOpen ? 'rotate-180' : ''"
            />
          </button>
        </div>
        <!-- Tablet + desktop type control: segmented radiogroup (mutually
             exclusive views); active segment inverts for contrast; arrow keys
             move the selection (WAI-ARIA select-only pattern) -->
        <div
          role="radiogroup"
          :aria-label="t('browse.mediaType')"
          class="relative hidden h-11 shrink-0 items-center gap-1 rounded-lg border border-zinc-200 bg-white p-1 sm:flex dark:border-white/10 dark:bg-zinc-800/60"
        >
          <!-- Sliding thumb: sits under the active segment and glides to the
               next one on selection. Its rect is measured from the button's
               own metrics, so it tracks locale label-width changes and the
               hidden -> visible flip when crossing the sm breakpoint -->
          <span
            v-if="thumbRect"
            aria-hidden="true"
            class="pointer-events-none absolute rounded-md bg-zinc-900 dark:bg-white"
            :class="
              thumbAnimated
                ? 'transition-[left,top,width,height] duration-200 ease-out motion-reduce:transition-none'
                : ''
            "
            :style="{
              left: `${thumbRect.left}px`,
              top: `${thumbRect.top}px`,
              width: `${thumbRect.width}px`,
              height: `${thumbRect.height}px`
            }"
          />
          <button
            v-for="opt in typeOptions"
            :key="opt.value"
            :ref="(el: unknown) => setTypeButtonRef(el, opt.value)"
            type="button"
            role="radio"
            :aria-checked="searchParams.type === opt.value"
            :tabindex="searchParams.type === opt.value ? 0 : -1"
            class="relative flex h-8 items-center justify-center rounded-md px-3 text-sm transition-colors duration-150 motion-reduce:transition-none"
            :class="
              searchParams.type === opt.value
                ? 'font-semibold text-white dark:text-zinc-900'
                : 'font-medium text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white'
            "
            @click="searchParams.type = opt.value"
            @keydown="handleTypeKeydown($event, opt.value)"
          >
            {{ opt.label }}
          </button>
        </div>
      </div>

      <!-- Always expanded on tablet/desktop (type control + genre chips stay
           visible). On phones it stays collapsed until the Filters toggle is
           tapped (grid rows 0fr -> 1fr); inert while collapsed so hidden
           controls leave the tab order. The phone-only type selector lives
           here so it appears with the panel. Transitions only activate one
           frame after the initial render, so the breakpoint correction
           (viewport width starts at 0 -> real value) never plays the unfold
           on page load on tablet/desktop -->
      <div
        :id="filterPanelId"
        class="filter-panel"
        :class="[panelAnimated ? 'filter-panel-anim' : '', panelExpanded ? 'filter-panel-open' : '']"
        :inert="!panelExpanded"
      >
        <div class="min-h-0 overflow-hidden">
          <div class="flex flex-col gap-3 pb-6 lg:pb-0">
            <USelect v-model="searchParams.type" :items="typeOptions" size="xl" class="w-full sm:hidden" />
            <div class="flex flex-wrap gap-1.5">
              <UButton
                v-for="g in filteredGenres"
                :key="`chip-${g.id}`"
                :label="t(g.label)"
                :variant="searchParams.genres.includes(g.id) ? 'solid' : 'outline'"
                size="xs"
                @click="toggleGenre(g.id)"
              />
            </div>
          </div>
        </div>
      </div>
    </div>

    <ServiceHealthBanner />

    <Transition name="search-fade" mode="out-in">
      <div v-if="showSkeletons" key="search-skeletons">
        <BrowseSearchStatus />
        <div class="grid grid-cols-1 gap-4 min-[600px]:grid-cols-2 min-[900px]:grid-cols-3 2xl:grid-cols-4">
          <div v-for="n in 12" :key="`search-skeleton-${n}`" class="relative">
            <USkeleton class="aspect-video w-full rounded-xl" />
            <!-- Light flows across the placeholder instead of a spinner -->
            <div
              class="logo-shine pointer-events-none absolute inset-0 rounded-xl bg-gradient-to-r from-transparent via-white/40 to-transparent bg-[length:200%_100%] motion-reduce:animate-none dark:via-white/10"
              aria-hidden="true"
            />
          </div>
        </div>
      </div>

      <div v-else-if="results.length > 0" key="search-results" class="relative">
        <TransitionGroup
          name="search-list"
          tag="div"
          class="relative grid grid-cols-1 gap-4 min-[600px]:grid-cols-2 min-[900px]:grid-cols-3 2xl:grid-cols-4 transition-opacity duration-200"
          :class="dimmed ? 'opacity-50' : 'opacity-100'"
          @before-leave="onBeforeLeave"
        >
          <SearchResultCard
            v-for="(item, idx) in results"
            :id="item.id"
            :key="`${item.type}-${item.id}`"
            :style="`--i: ${idx}`"
            :type="item.type"
            :title="item.title"
            :overview="item.overview"
            :poster-url="item.posterUrl"
            :backdrop-url="item.backdropUrl"
            :year="item.year"
            :rating="item.rating"
            :in-library="item.inLibrary"
            :genres="genreLabelsFor(item.type, item.genres)"
            @click="goToItem(item)"
          />
        </TransitionGroup>
        <Transition name="search-fade">
          <div
            v-if="searchPhase === 'error'"
            class="pointer-events-none absolute top-1 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-white/90 px-2.5 py-1 shadow-sm backdrop-blur-sm dark:bg-zinc-800/90"
          >
            <UIcon name="i-lucide-alert-circle" class="size-3.5 text-red-500" />
            <span class="text-xs font-medium text-red-600 dark:text-red-400">{{ t('browse.searchError') }}</span>
          </div>
        </Transition>
      </div>

      <div
        v-else-if="searchPhase === 'empty'"
        key="search-empty"
        class="py-20 text-center text-zinc-500 dark:text-zinc-400"
      >
        <p class="text-sm sm:text-base">
          {{
            searchParams.q.trim() ? t(emptyStateKey, { query: searchParams.q.trim() }) : t('browse.noResultsGeneric')
          }}
        </p>
        <p class="mt-2 text-xs text-zinc-400 dark:text-zinc-500">{{ t('browse.noResultsHint') }}</p>
      </div>

      <div
        v-else-if="searchPhase === 'error'"
        key="search-error"
        class="py-20 text-center text-zinc-500 dark:text-zinc-400"
      >
        {{ t('browse.searchError') }}
      </div>

      <div v-else-if="searchPhase === 'idle'" key="browse-default">
        <div v-reveal>
          <MediaCarousel
            :title="t('browse.trending')"
            :items="filteredTrending"
            :loading="trendingPending"
            morph
            @item-click="goToItem"
          />
        </div>
        <div v-reveal>
          <BrowseShowcase :items="filteredTrending" :loading="trendingPending" />
        </div>
        <div v-if="!isTvOnly" v-reveal="1">
          <MediaCarousel
            :title="t('browse.popularMovies')"
            :items="popularMoviesTyped"
            :loading="popularPending"
            morph
            @item-click="goToItem"
          />
        </div>

        <InviewSection v-if="!isMovieOnly" @visible="popularTvVisible = true">
          <MediaCarousel
            :title="t('browse.popularTv')"
            :items="popularTvShowsTyped"
            :loading="popularPending"
            morph
            @item-click="goToItem"
          />
        </InviewSection>

        <div v-reveal>
          <BrowseSpotlight v-if="visibleSpotlights[0]" :item="visibleSpotlights[0]" />
        </div>

        <InviewSection
          v-for="g in visibleMovieGenres"
          :key="`movie-${g.id}`"
          @visible="genreVisible[`movie-${g.id}`] = true"
        >
          <MediaCarousel
            :title="t(g.key)"
            :items="genreMovieItems[g.id] ?? []"
            :loading="genreMoviePending[g.id]"
            morph
            @item-click="goToItem"
          />
        </InviewSection>

        <div v-reveal>
          <BrowseSpotlight v-if="searchParams.type === 'all' && visibleSpotlights[1]" :item="visibleSpotlights[1]" />
        </div>

        <InviewSection v-for="g in visibleTvGenres" :key="`tv-${g.id}`" @visible="genreVisible[`tv-${g.id}`] = true">
          <MediaCarousel
            :title="t(g.key)"
            :items="genreTvItems[g.id] ?? []"
            :loading="genreTvPending[g.id]"
            morph
            @item-click="goToItem"
          />
        </InviewSection>

        <div v-reveal>
          <BrowseSpotlight v-if="visibleSpotlights[2]" :item="visibleSpotlights[2]" />
        </div>

        <InviewSection v-if="!isTvOnly" @visible="topRatedVisible = true">
          <MediaCarousel
            :title="t('browse.topRated')"
            :items="topRatedMoviesTyped"
            :loading="topRatedPending"
            morph
            @item-click="goToItem"
          />
        </InviewSection>
      </div>
    </Transition>

    <!-- Blocking dialog while the metadata service is unavailable -->
    <ServiceHealthModal v-if="tmdbBlocked" service="tmdb" />
  </div>
</template>

<script setup lang="ts">
import type { MediaCarouselItem } from '~/types/media'
import type { AutocompleteSuggestion } from '~/types/autocomplete'
import type { SearchResultItem, TypeThumbRect } from '~/types/browse'
import { useGoToItem } from '~/composables/useNavigate'

const { t, locale } = useI18n()
const { goToItem } = useGoToItem()
const { onBeforeLeave } = useGridLeavePin()
const route = useRoute()
const router = useRouter()
const { tmdbBlocked } = useServiceHealth()

useSeoMeta({
  title: () => `${t('nav.browse')} | ${t('seo.title')}`
})

const searchParams = reactive({
  q: '',
  type: 'all',
  genres: [] as number[]
})

const localeRef = toRef(locale)
const typeRef = toRef(() => searchParams.type)
const { suggestions, isOpen, close } = useAutocomplete(
  toRef(() => searchParams.q),
  typeRef,
  localeRef
)

function selectSuggestion(item: AutocompleteSuggestion) {
  close()
  goToItem({ id: item.id, type: item.type })
}

function handleClickOutside(e: MouseEvent) {
  const target = e.target as HTMLElement
  if (!target.closest('[data-autocomplete]')) {
    close()
  }
}

// Phones: the hint list only makes sense while the user can type AND the
// virtual keyboard is up. `keyboardVisible` goes false when the user swipes
// the keyboard away (the input keeps focus) and the dropdown hides with it;
// blurring the input closes the list after a short grace period so the click
// on a tapped suggestion still lands before the list unmounts.
// The keyboard gate applies only to coarse-pointer devices (phones/tablets):
// a narrow DESKTOP window is also <768px but never has a virtual keyboard,
// so `keyboardVisible` would stay false and the hints would never appear.
const { visible: keyboardVisible } = useKeyboardVisibility()
const isCoarsePointer = ref(false)
let blurCloseTimer: ReturnType<typeof setTimeout> | null = null

function onSearchFocus() {
  if (blurCloseTimer !== null) {
    clearTimeout(blurCloseTimer)
    blurCloseTimer = null
  }
  if (suggestions.value.length > 0) isOpen.value = true
}

function onSearchBlur() {
  if (blurCloseTimer !== null) clearTimeout(blurCloseTimer)
  blurCloseTimer = setTimeout(() => {
    blurCloseTimer = null
    close()
  }, 150)
}

onMounted(() => {
  document.addEventListener('click', handleClickOutside)
  isCoarsePointer.value = window.matchMedia('(pointer: coarse)').matches
})

onUnmounted(() => {
  document.removeEventListener('click', handleClickOutside)
  if (blurCloseTimer !== null) clearTimeout(blurCloseTimer)
})

// Sticky control bar: flush at the viewport top on desktop (top-0) with
// CONSTANT top padding (bar height never changes, so no scroll jump when it
// pins/unpins); pinned under the app header on mobile (measured offset). A
// 1px sentinel sits above the bar in normal flow; the
// IntersectionObserver's rootMargin shrinks the viewport top to the sticky
// line so "stuck" fires exactly when the bar pins. The -mt-4 / lg:-mt-6
// resting margin lifts the bar's pinning point, so the observer line must be
// lifted by the same amount to stay in sync with the pin moment.
const { width, smallerThan } = useBreakpoints()
const isMobileBar = computed(() => smallerThan('lg'))
const isPhoneBar = computed(() => smallerThan('sm'))
// Suggestion dropdown + marquee titles are a mobile-only mechanism (<768px),
// matching the original behaviour before the sticky-bar work made it global
const isSuggestionMobile = computed(() => smallerThan('md'))
const sentinelRef = ref<HTMLElement | null>(null)
const stuck = ref(false)
const filterOpen = ref(false)
const mobileTop = ref(0)
let observer: IntersectionObserver | null = null

// Phones: the panel follows the Filters toggle (user-driven, no scroll
// coupling). Tablet/desktop: type control + genre chips stay visible always.
const panelExpanded = computed(() => (isPhoneBar.value ? filterOpen.value : true))

// The panel's transitions switch on one frame AFTER the initial render. The
// viewport width ref starts at 0, so the first render (SSR + hydration) reads
// as "phone" and renders the panel collapsed; when the real width lands on
// tablet/desktop the panel flips open. Enabling transitions only after that
// flip has painted keeps the landing unfold invisible; user-driven phone
// toggles still animate normally.
const panelAnimated = ref(false)

onMounted(() => {
  void nextTick(() => {
    // Place the thumb before its transition class is enabled so the first
    // paint sits under the active segment instead of gliding in from 0,0
    updateThumb()
    requestAnimationFrame(() => {
      panelAnimated.value = true
      thumbAnimated.value = true
    })
  })
})
const barTopStyle = computed(() =>
  isMobileBar.value && mobileTop.value > 0 ? { top: `${mobileTop.value}px` } : undefined
)

function measureHeader() {
  const header = document.querySelector<HTMLElement>('[data-mobile-header]')
  mobileTop.value = header ? header.getBoundingClientRect().bottom : 0
}

function createObserver() {
  observer?.disconnect()
  const sentinel = sentinelRef.value
  if (sentinel === null) return
  // Matches the -mt-4 / lg:-mt-6 classes on the bar
  const restMargin = isMobileBar.value ? 16 : 24
  const offset = (isMobileBar.value ? mobileTop.value : 0) + restMargin
  observer = new IntersectionObserver(
    (entries) => {
      const entry = entries[0]
      stuck.value = entry !== undefined && entry.isIntersecting === false
    },
    { rootMargin: `-${offset}px 0px 0px 0px`, threshold: 0 }
  )
  observer.observe(sentinel)
}

onMounted(() => {
  measureHeader()
  createObserver()
})

watch(width, measureHeader)
watch([isMobileBar, mobileTop], createObserver)

onUnmounted(() => {
  observer?.disconnect()
})

const typeOptions = computed(() => [
  { label: t('browse.searchAll'), value: 'all' },
  { label: t('browse.searchMovies'), value: 'movie' },
  { label: t('browse.searchTv'), value: 'tv' }
])

const filterPanelId = 'browse-filter-panel'
const typeOrder: readonly string[] = ['all', 'movie', 'tv']
const typeButtonRefs = new Map<string, HTMLButtonElement>()

function setTypeButtonRef(el: unknown, value: string) {
  if (el instanceof HTMLButtonElement) typeButtonRefs.set(value, el)
  else typeButtonRefs.delete(value)
}

// Keyboard support for the segmented type control (APG select-only pattern):
// arrows cycle the options, Home/End jump, focus follows the selection
function handleTypeKeydown(e: KeyboardEvent, value: string) {
  let next: number | null = null
  const current = typeOrder.indexOf(value)
  if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (current + 1) % typeOrder.length
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (current + typeOrder.length - 1) % typeOrder.length
  else if (e.key === 'Home') next = 0
  else if (e.key === 'End') next = typeOrder.length - 1
  if (next === null) return
  e.preventDefault()
  const target = typeOrder[next]
  if (target === undefined) return
  searchParams.type = target
  void nextTick(() => {
    typeButtonRefs.get(target)?.focus()
  })
}

// Sliding thumb behind the active type segment (tablet/desktop only). The
// rect is read from the active button's own metrics so it follows label
// widths across locales and stays correct when the control flips from
// display:none to visible at the sm breakpoint; a zero-size measurement
// unmounts the thumb so it reappears in place without a glide.
const thumbRect = ref<TypeThumbRect | null>(null)
const thumbAnimated = ref(false)

function updateThumb() {
  const btn = typeButtonRefs.get(searchParams.type)
  if (!btn || btn.offsetWidth === 0 || btn.offsetHeight === 0) {
    thumbRect.value = null
    return
  }
  thumbRect.value = {
    left: btn.offsetLeft,
    top: btn.offsetTop,
    width: btn.offsetWidth,
    height: btn.offsetHeight
  }
}

// Re-measure when the selection moves (the glide itself is a CSS transition
// on the thumb), the labels change width on a locale switch, or the control
// appears/disappears at the sm breakpoint (hidden buttons report 0x0 metrics)
watch([() => searchParams.type, typeOptions, isPhoneBar], () => {
  void nextTick(updateThumb)
})

const allGenres = [
  { id: 1, label: 'browse.action', movieId: 28, tvId: 10759 },
  { id: 2, label: 'browse.adventure', movieId: 12, tvId: 10759 },
  { id: 3, label: 'browse.animation', movieId: 16, tvId: 16 },
  { id: 4, label: 'browse.comedy', movieId: 35, tvId: 35 },
  { id: 5, label: 'browse.crime', movieId: 80, tvId: 80 },
  { id: 6, label: 'browse.documentary', movieId: 99, tvId: 99 },
  { id: 7, label: 'browse.drama', movieId: 18, tvId: 18 },
  { id: 8, label: 'browse.family', movieId: 10751, tvId: 10751 },
  { id: 9, label: 'browse.fantasy', movieId: 14, tvId: 10765 },
  { id: 10, label: 'browse.history', movieId: 36, tvId: null },
  { id: 11, label: 'browse.horror', movieId: 27, tvId: null },
  { id: 12, label: 'browse.kids', movieId: null, tvId: 10762 },
  { id: 13, label: 'browse.music', movieId: 10402, tvId: null },
  { id: 14, label: 'browse.mystery', movieId: 9648, tvId: 9648 },
  { id: 15, label: 'browse.reality', movieId: null, tvId: 10764 },
  { id: 16, label: 'browse.romance', movieId: 10749, tvId: null },
  { id: 17, label: 'browse.scifi', movieId: 878, tvId: 10765 },
  { id: 18, label: 'browse.thriller', movieId: 53, tvId: null },
  { id: 19, label: 'browse.war', movieId: 10752, tvId: 10768 },
  { id: 20, label: 'browse.western', movieId: 37, tvId: 37 }
]

const filteredGenres = computed(() => {
  if (searchParams.type === 'movie') return allGenres.filter((g) => g.movieId !== null)
  if (searchParams.type === 'tv') return allGenres.filter((g) => g.tvId !== null)
  return allGenres
})

function toggleGenre(id: number) {
  const idx = searchParams.genres.indexOf(id)
  if (idx >= 0) {
    searchParams.genres.splice(idx, 1)
  } else {
    searchParams.genres.push(id)
  }
}

// Maps raw TMDB genre IDs from search results to localized chip labels
function genreLabelsFor(type: 'movie' | 'tv', genreIds: string[]): string[] {
  const labels: string[] = []
  for (const gid of genreIds) {
    const g = allGenres.find((x) => (type === 'movie' ? x.movieId : x.tvId) === Number(gid))
    if (g) labels.push(t(g.label))
  }
  return labels
}

function buildGenreParams() {
  const movieIds: string[] = []
  const tvIds: string[] = []
  for (const genreId of searchParams.genres) {
    const g = allGenres.find((x) => x.id === genreId)
    if (!g) continue
    if (searchParams.type !== 'tv' && g.movieId !== null) movieIds.push(String(g.movieId))
    if (searchParams.type !== 'movie' && g.tvId !== null) tvIds.push(String(g.tvId))
  }
  return { movieGenre: movieIds.join(','), tvGenre: tvIds.join(',') }
}

watch(
  () => route.query,
  (q) => {
    searchParams.q = (q.q as string) ?? ''
    searchParams.type = (q.type as string) ?? 'all'
    searchParams.genres =
      typeof q.genres === 'string'
        ? q.genres
            .split(',')
            .map(Number)
            .filter((n) => !Number.isNaN(n) && n > 0)
        : []
  },
  { immediate: true }
)

watch(
  () => searchParams.type,
  () => {
    searchParams.genres = searchParams.genres.filter((id) => {
      const g = allGenres.find((x) => x.id === id)
      if (!g) return false
      if (searchParams.type === 'movie') return g.movieId !== null
      if (searchParams.type === 'tv') return g.tvId !== null
      return true
    })
  }
)

watch(
  searchParams,
  () => {
    const q: Record<string, string> = {}
    if (searchParams.q) q.q = searchParams.q
    if (searchParams.type !== 'all') q.type = searchParams.type
    if (searchParams.genres.length > 0) q.genres = searchParams.genres.join(',')
    void router.replace({ query: q })
  },
  { deep: true }
)

function fetchResults(signal: AbortSignal): Promise<SearchResultItem[]> {
  const genreParams = buildGenreParams()
  if (searchParams.q.trim().length >= 2) {
    return $fetch<{ results: SearchResultItem[] }>('/api/browse/search', {
      query: {
        q: searchParams.q.trim(),
        type: searchParams.type,
        ...genreParams,
        locale: locale.value
      },
      signal
    }).then((data) => data.results)
  }
  return $fetch<{ results: SearchResultItem[] }>('/api/browse/discover', {
    query: { ...genreParams, type: searchParams.type, locale: locale.value },
    signal
  }).then((data) => data.results)
}

const {
  phase: searchPhase,
  results,
  showSkeletons,
  dimmed
} = useBrowseSearch({
  q: () => searchParams.q,
  type: () => searchParams.type,
  genres: () => searchParams.genres,
  locale: () => locale.value,
  fetchResults
})

const emptyStateKeys = ['browse.noResults1', 'browse.noResults2', 'browse.noResults3', 'browse.noResults4']
const emptyStateKey = ref('browse.noResults1')

watch(searchPhase, (phase) => {
  if (phase === 'empty') {
    emptyStateKey.value = emptyStateKeys[Math.floor(Math.random() * emptyStateKeys.length)] ?? 'browse.noResults1'
  }
})

const popularTvVisible = ref(false)
const topRatedVisible = ref(false)
const genreVisible = reactive<Record<string, boolean>>({})

const { data: popularData, pending: popularPending } = await useFetch('/api/browse/popular', {
  query: computed(() => ({ locale: locale.value })),
  watch: [locale]
})

const popularMovies = computed(() => popularData.value?.movies ?? [])
const popularTvShows = computed(() => popularData.value?.tv ?? [])

const popularMoviesTyped = computed(
  () =>
    popularMovies.value.map((m: Record<string, unknown>) => ({
      ...m,
      type: 'movie' as const,
      logoUrl: null
    })) as MediaCarouselItem[]
)
const popularTvShowsTyped = computed(
  () =>
    popularTvShows.value.map((m: Record<string, unknown>) => ({
      ...m,
      type: 'tv' as const,
      logoUrl: null
    })) as MediaCarouselItem[]
)

const { data: trendingData, pending: trendingPending } = await useFetch('/api/browse/trending', {
  query: computed(() => ({ locale: locale.value })),
  watch: [locale]
})

const trendingItems = computed(() => trendingData.value?.items ?? [])

const isMovieOnly = computed(() => searchParams.type === 'movie')
const isTvOnly = computed(() => searchParams.type === 'tv')

const filteredTrending = computed(() =>
  searchParams.type === 'all' ? trendingItems.value : trendingItems.value.filter((i) => i.type === searchParams.type)
)

const { data: spotlightsData } = await useFetch('/api/browse/spotlights', {
  query: computed(() => ({ locale: locale.value })),
  watch: [locale]
})
const spotlights = computed(() => spotlightsData.value?.items ?? [])

const visibleSpotlights = computed(() =>
  searchParams.type === 'all' ? spotlights.value : spotlights.value.filter((s) => s.type === searchParams.type)
)

const { data: topRatedData, pending: topRatedPending } = await useFetch('/api/browse/top-rated', {
  query: computed(() => ({ locale: locale.value })),
  immediate: false,
  watch: [locale, topRatedVisible]
})

const topRatedMovies = computed(() => topRatedData.value?.movies ?? [])

const topRatedMoviesTyped = computed(
  () =>
    topRatedMovies.value.map((m: Record<string, unknown>) => ({
      ...m,
      type: 'movie' as const,
      logoUrl: null
    })) as MediaCarouselItem[]
)

const movieGenres = [
  { id: 28, key: 'browse.action' },
  { id: 12, key: 'browse.adventure' },
  { id: 35, key: 'browse.comedy' },
  { id: 18, key: 'browse.drama' },
  { id: 878, key: 'browse.scifi' },
  { id: 27, key: 'browse.horror' },
  { id: 53, key: 'browse.thriller' },
  { id: 16, key: 'browse.animation' },
  { id: 99, key: 'browse.documentary' },
  { id: 80, key: 'browse.crime' },
  { id: 10751, key: 'browse.family' },
  { id: 14, key: 'browse.fantasy' },
  { id: 9648, key: 'browse.mystery' },
  { id: 10402, key: 'browse.music' }
]

const tvGenres = [
  { id: 10759, key: 'browse.action' },
  { id: 35, key: 'browse.comedy' },
  { id: 18, key: 'browse.drama' },
  { id: 10765, key: 'browse.scifi' },
  { id: 80, key: 'browse.crime' },
  { id: 10762, key: 'browse.animation' },
  { id: 10749, key: 'browse.romance' },
  { id: 9648, key: 'browse.mystery' },
  { id: 10768, key: 'browse.war' },
  { id: 10764, key: 'browse.reality' },
  { id: 99, key: 'browse.documentary' }
]

const visibleMovieGenres = computed(() => (isTvOnly.value ? [] : movieGenres))
const visibleTvGenres = computed(() => (isMovieOnly.value ? [] : tvGenres))

const genreMovieItems = reactive<Record<number, MediaCarouselItem[]>>({})
const genreMoviePending = reactive<Record<number, boolean>>({})
const genreTvItems = reactive<Record<number, MediaCarouselItem[]>>({})
const genreTvPending = reactive<Record<number, boolean>>({})

// Genre carousels load from IntersectionObserver callbacks after mount, where
// `useFetch` is not allowed (NUXT_E3003), so use `$fetch` instead. The request
// token per genre prevents a locale switch mid-flight from applying stale data.
function makeGenreLoader(
  items: Record<number, MediaCarouselItem[]>,
  pending: Record<number, boolean>,
  mediaType: 'movie' | 'tv'
) {
  const loaded = new Set<number>()
  const requests = new Map<number, number>()

  async function load(id: number) {
    const req = (requests.get(id) ?? 0) + 1
    requests.set(id, req)
    pending[id] = true
    try {
      const res = await $fetch<{ items: MediaCarouselItem[] }>('/api/browse/genre', {
        query: { genreId: id, mediaType, locale: locale.value }
      })
      if (requests.get(id) === req) items[id] = res.items ?? []
    } catch {
      // TMDB failure: keep the carousel empty (matches the old null-data behavior)
    } finally {
      if (requests.get(id) === req) pending[id] = false
    }
  }

  return {
    markVisible(id: number) {
      loaded.add(id)
      void load(id)
    },
    reloadAll() {
      for (const id of loaded) void load(id)
    }
  }
}

const movieGenreLoader = makeGenreLoader(genreMovieItems, genreMoviePending, 'movie')
const tvGenreLoader = makeGenreLoader(genreTvItems, genreTvPending, 'tv')

for (const g of movieGenres) {
  watch(
    () => genreVisible[`movie-${g.id}`],
    (visible) => {
      if (visible === true) movieGenreLoader.markVisible(g.id)
    },
    { once: true }
  )
}

for (const g of tvGenres) {
  watch(
    () => genreVisible[`tv-${g.id}`],
    (visible) => {
      if (visible === true) tvGenreLoader.markVisible(g.id)
    },
    { once: true }
  )
}

watch(locale, () => {
  movieGenreLoader.reloadAll()
  tvGenreLoader.reloadAll()
})
</script>

<style scoped>
/* Filter panel collapse: animating grid rows (0fr -> 1fr) avoids measuring
   content height; degrades to an instant toggle where unsupported. The
   transitions live on .filter-panel-anim, which only activates one frame
   after the initial render (see panelAnimated) so the tablet/desktop
   breakpoint correction never plays the unfold on page load */
.filter-panel {
  display: grid;
  grid-template-rows: 0fr;
}

.filter-panel-open {
  grid-template-rows: 1fr;
}

.filter-panel > div {
  min-height: 0;
  overflow: hidden;
  opacity: 0;
}

.filter-panel-open > div {
  opacity: 1;
}

.filter-panel-anim {
  transition: grid-template-rows 0.25s ease;
}

.filter-panel-anim > div {
  transition: opacity 0.2s ease;
}

/* Mobile autocomplete dropdown: fades in slightly from above */
.suggestions-fade-enter-active,
.suggestions-fade-leave-active {
  transition:
    opacity 0.15s ease,
    transform 0.15s ease;
}

.suggestions-fade-enter-from,
.suggestions-fade-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}

@media (prefers-reduced-motion: reduce) {
  .filter-panel-anim,
  .filter-panel-anim > div,
  .suggestions-fade-enter-active,
  .suggestions-fade-leave-active {
    transition: none;
  }

  /* The v-reveal utilities have no built-in reduced-motion handling: reveal
     instantly instead of animating (opacity 1 so nothing stays hidden) */
  .fade-in.revealed,
  .reveal.revealed {
    animation: none;
    opacity: 1;
  }
}
</style>
