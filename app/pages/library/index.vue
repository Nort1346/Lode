<template>
  <div>
    <div v-reveal class="mb-1 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
      <div class="min-w-0">
        <h1 class="text-3xl font-bold text-zinc-900 dark:text-white">
          {{ t('library.title') }}
        </h1>
        <p class="mt-1 max-w-2xl text-sm text-zinc-500 dark:text-zinc-400">
          {{ t('library.subtitle') }}
        </p>
      </div>

      <dl class="flex flex-wrap items-start gap-x-7 gap-y-3">
        <div v-for="stat in stats" :key="stat.key" class="min-w-14">
          <dd class="text-xl font-semibold text-zinc-900 tabular-nums dark:text-white">
            <USkeleton v-if="loading" class="h-5 w-8 rounded" />
            <template v-else>{{ stat.value }}</template>
          </dd>
          <dt class="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
            {{ stat.label }}
          </dt>
        </div>
      </dl>
    </div>

    <div ref="sentinelRef" class="h-px" aria-hidden="true" />

    <div
      v-reveal="'fade'"
      class="sticky z-20 -mx-4 border-b border-transparent px-4 pt-5 pb-3 transition-[background-color,border-color,box-shadow] duration-200 motion-reduce:transition-none lg:-mx-6 lg:top-0 lg:px-6"
      :class="
        stuck ? 'border-zinc-200/70 bg-white/85 shadow-sm backdrop-blur-md dark:border-white/8 dark:bg-zinc-900/85' : ''
      "
      :style="barTopStyle"
    >
      <div class="flex flex-col sm:gap-3">
        <div class="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div class="flex min-w-0 items-center gap-2">
            <UInput
              v-model="query"
              :placeholder="t('library.searchPlaceholder')"
              :aria-label="t('library.searchLabel')"
              leading-icon="i-lucide-search"
              size="xl"
              :ui="{ base: 'h-11' }"
              class="w-full min-w-0 flex-1"
              autocomplete="off"
              spellcheck="false"
              enterkeyhint="search"
              @keydown.esc="query = ''"
            >
              <template #trailing>
                <UButton
                  v-if="query.length > 0"
                  type="button"
                  color="neutral"
                  variant="link"
                  size="sm"
                  icon="i-lucide-x"
                  :aria-label="t('library.clearSearch')"
                  @click="query = ''"
                />
              </template>
            </UInput>

            <!-- On phones the sort controls live in a collapsible panel so the
                 pinned bar stays a single compact row alongside the search. -->
            <UButton
              v-if="isPhoneBar"
              type="button"
              color="neutral"
              variant="outline"
              size="lg"
              class="h-11 shrink-0 justify-center px-3"
              :icon="filterOpen ? 'i-lucide-chevron-up' : 'i-lucide-sliders-horizontal'"
              :aria-label="t('library.filters')"
              :aria-expanded="filterOpen"
              :aria-controls="libraryFilterPanelId"
              @click="filterOpen = !filterOpen"
            />
          </div>

          <div
            :id="libraryFilterPanelId"
            class="library-filter-panel"
            :class="[
              panelAnimated ? 'library-filter-panel-anim' : '',
              panelExpanded ? 'library-filter-panel-open' : ''
            ]"
            :inert="!panelExpanded"
          >
            <div class="min-h-0 overflow-hidden sm:overflow-visible">
              <div class="flex items-center gap-2 pt-2 sm:pt-0">
                <USelect
                  :model-value="sort"
                  :items="sortOptions"
                  :aria-label="t('library.sortBy')"
                  size="xl"
                  :ui="{ base: 'h-11' }"
                  class="min-w-0 flex-1 sm:w-44"
                  @update:model-value="onSortChange"
                />
                <UButton
                  :icon="directionIcon"
                  color="neutral"
                  variant="outline"
                  size="lg"
                  class="h-11 w-11 shrink-0 justify-center p-0"
                  :aria-label="t('library.sortDirection')"
                  :title="directionLabel"
                  @click="toggleDirection"
                />
                <UButton
                  icon="i-lucide-refresh-cw"
                  color="neutral"
                  variant="outline"
                  size="lg"
                  class="h-11 w-11 shrink-0 justify-center p-0"
                  :loading="refreshing"
                  :aria-label="t('library.refresh')"
                  :title="t('library.refresh')"
                  @click="refreshLibrary"
                />
              </div>
            </div>
          </div>
        </div>

        <!-- The type toggle collapses with the filters on phones: only the
             search field and the Filters button stay in the pinned bar. -->
        <div
          class="library-filter-panel"
          :class="[panelAnimated ? 'library-filter-panel-anim' : '', panelExpanded ? 'library-filter-panel-open' : '']"
          :inert="!panelExpanded"
        >
          <div class="min-h-0 overflow-hidden sm:overflow-visible">
            <div class="flex items-center justify-between gap-3 pt-3 sm:pt-0">
              <div
                role="tablist"
                :aria-label="t('library.title')"
                class="relative grid w-full grid-cols-2 rounded-lg border border-zinc-200 bg-zinc-100 p-1 sm:w-72 dark:border-white/10 dark:bg-white/5"
              >
                <span
                  aria-hidden="true"
                  class="pointer-events-none absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-md bg-white shadow-sm ring-1 ring-black/5 transition-transform duration-300 ease-out motion-reduce:transition-none dark:bg-zinc-700 dark:ring-white/10"
                  :class="activeType === 'series' ? 'translate-x-full' : ''"
                />
                <button
                  v-for="tab in tabs"
                  :key="tab.value"
                  type="button"
                  role="tab"
                  :aria-selected="activeType === tab.value"
                  class="relative z-10 flex h-9 items-center justify-center gap-2 rounded-md text-sm transition-colors duration-200 motion-reduce:transition-none"
                  :class="
                    activeType === tab.value
                      ? 'font-semibold text-zinc-900 dark:text-white'
                      : 'font-medium text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200'
                  "
                  @click="activeType = tab.value"
                >
                  {{ tab.label }}
                  <span
                    v-if="!loading"
                    class="rounded px-1.5 py-0.5 text-[10px] font-bold tabular-nums"
                    :class="
                      activeType === tab.value
                        ? 'bg-zinc-100 text-zinc-600 dark:bg-white/10 dark:text-zinc-200'
                        : 'bg-zinc-200/70 text-zinc-500 dark:bg-white/5 dark:text-zinc-400'
                    "
                  >
                    {{ tab.count }}
                  </span>
                </button>
              </div>

              <p
                v-if="showResultsMeta"
                class="hidden text-xs font-medium text-zinc-500 tabular-nums sm:block dark:text-zinc-400"
              >
                {{ t('library.showing', { shown: visibleOnPage.length, total: visibleItems.length }) }}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div class="mt-3">
      <Transition name="library-swap" mode="out-in">
        <div :key="contentKey">
          <div v-if="loading" :class="GRID_CLASSES" aria-busy="true">
            <div v-for="n in 12" :key="`library-skeleton-${n}`">
              <USkeleton class="aspect-2/3 w-full rounded-xl" />
              <USkeleton class="mt-2 h-4 w-3/4 rounded" />
              <USkeleton class="mt-1 h-3 w-1/2 rounded" />
            </div>
          </div>

          <LibraryEmptyState
            v-else-if="showOffline"
            icon="i-lucide-cloud-off"
            :title="t('library.offlineTitle')"
            :description="t('library.offlineDesc')"
          >
            <UButton icon="i-lucide-refresh-cw" :label="t('library.retry')" @click="loadLibrary()" />
          </LibraryEmptyState>

          <LibraryEmptyState
            v-else-if="showUnconfigured"
            icon="i-lucide-server-off"
            :title="t('library.notConfiguredTitle')"
            :description="t('library.notConfiguredDesc')"
          >
            <UButton
              v-if="isAdmin"
              to="/admin/settings"
              icon="i-lucide-settings"
              color="neutral"
              variant="soft"
              :label="t('library.openSettings')"
            />
          </LibraryEmptyState>

          <LibraryEmptyState
            v-else-if="showEmpty"
            icon="i-lucide-library-big"
            :title="t('library.emptyTitle')"
            :description="t('library.emptyDesc')"
          >
            <UButton
              icon="i-lucide-refresh-cw"
              color="neutral"
              variant="soft"
              :label="t('library.refresh')"
              :loading="refreshing"
              @click="refreshLibrary"
            />
          </LibraryEmptyState>

          <LibraryEmptyState
            v-else-if="visibleItems.length === 0"
            icon="i-lucide-search-x"
            :title="t('library.noResultsTitle')"
            :description="t('library.noResultsDesc')"
          >
            <UButton
              v-if="query.length > 0"
              icon="i-lucide-x"
              color="neutral"
              variant="soft"
              :label="t('library.clearSearch')"
              @click="query = ''"
            />
          </LibraryEmptyState>

          <TransitionGroup
            v-else
            v-flip
            name="card-list"
            tag="div"
            :move-class="'flip-noop'"
            :class="`${GRID_CLASSES} relative`"
            @before-leave="onBeforeLeave"
          >
            <MediaCard
              v-for="(item, idx) in visibleOnPage"
              :id="item.tmdbId ?? 0"
              :key="item.id"
              :data-flip-key="item.id"
              :style="`--i: ${idx}`"
              :type="cardType(item)"
              :title="item.title"
              :overview="item.overview"
              :poster-url="item.posterUrl"
              :subtitle="metaLine(item)"
              :rating="item.rating ?? 0"
              :genres="item.genres"
              :show-type-badge="false"
              :tilt="false"
              @click="openItem(item)"
            />
          </TransitionGroup>
        </div>
      </Transition>
    </div>

    <div v-if="total > PAGE_SIZE" class="flex max-w-full justify-center overflow-x-auto px-2 pt-6 pb-2 sm:px-4">
      <UPagination
        v-model:page="page"
        :total="total"
        :items-per-page="PAGE_SIZE"
        :sibling-count="smallerThan('sm') ? 0 : 1"
        :show-edges="!smallerThan('sm')"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import type {
  LibraryItem,
  LibraryMediaType,
  LibraryResponse,
  LibrarySortDirection,
  LibrarySortKey
} from '#shared/library'
import { emptyLibraryStats, isLibrarySortKey, LIBRARY_PAGE_SIZE } from '#shared/library'
import type { LibrarySortOption, LibraryStat, LibraryTab } from '~/types/library'
import { defaultLibraryDirection, filterLibraryItems, sortLibraryItems } from '~/utils/library'
import { useGoToItem } from '~/composables/useNavigate'

definePageMeta({
  middleware: 'auth'
})

const { t, locale } = useI18n()
const { user } = useUserSession()
const toast = useToast()
const { smallerThan } = useBreakpoints()
const { goToItem } = useGoToItem()
const { onBeforeLeave } = useGridLeavePin()

const PAGE_SIZE = LIBRARY_PAGE_SIZE
const GRID_CLASSES = 'grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6'
const libraryFilterPanelId = 'library-filter-panel'

useSeoMeta({
  title: () => `${t('library.title')} | ${t('seo.title')}`
})

const isAdmin = computed(() => user.value?.role === 'admin')

const data = ref<LibraryResponse | null>(null)
const loading = ref(true)
const loadFailed = ref(false)
const refreshing = ref(false)

const items = computed(() => data.value?.items ?? [])
const libraryStats = computed(() => data.value?.stats ?? emptyLibraryStats())

const activeType = ref<LibraryMediaType>('movie')
const query = ref('')
const sort = ref<LibrarySortKey>('added')
const direction = ref<LibrarySortDirection>('desc')

const page = ref(1)
const filterOpen = ref(false)
const panelAnimated = ref(false)
const isPhoneBar = computed(() => smallerThan('sm'))
const panelExpanded = computed(() => !isPhoneBar.value || filterOpen.value)

const counts = computed(() => {
  let movies = 0
  let series = 0
  for (const item of items.value) {
    if (item.type === 'movie') movies += 1
    else series += 1
  }
  return { movie: movies, series }
})

const tabs = computed<LibraryTab[]>(() => [
  { value: 'movie', label: t('library.movies'), count: counts.value.movie },
  { value: 'series', label: t('library.series'), count: counts.value.series }
])

const stats = computed<LibraryStat[]>(() => [
  { key: 'movies', label: t('library.stats.movies'), value: libraryStats.value.movies },
  { key: 'series', label: t('library.stats.series'), value: libraryStats.value.series },
  { key: 'episodes', label: t('library.stats.episodes'), value: libraryStats.value.episodes },
  { key: 'genres', label: t('library.stats.genres'), value: libraryStats.value.genres }
])

const sortOptions = computed<LibrarySortOption[]>(() => [
  { value: 'added', label: t('library.sortAdded') },
  { value: 'title', label: t('library.sortTitle') },
  { value: 'year', label: t('library.sortYear') },
  { value: 'rating', label: t('library.sortRating') },
  { value: 'runtime', label: t('library.sortRuntime') }
])

const visibleItems = computed(() =>
  sortLibraryItems(
    filterLibraryItems(items.value, activeType.value, query.value),
    sort.value,
    direction.value,
    locale.value
  )
)
const total = computed(() => visibleItems.value.length)
const visibleOnPage = computed(() => visibleItems.value.slice((page.value - 1) * PAGE_SIZE, page.value * PAGE_SIZE))

watch([activeType, query, sort, direction], () => {
  page.value = 1
})
watch(total, (value) => {
  const pages = Math.max(1, Math.ceil(value / PAGE_SIZE))
  if (page.value > pages) page.value = pages
})

const directionIcon = computed(() =>
  direction.value === 'asc' ? 'i-lucide-arrow-up-narrow-wide' : 'i-lucide-arrow-down-narrow-wide'
)
const directionLabel = computed(() => (direction.value === 'asc' ? t('library.ascending') : t('library.descending')))

const showOffline = computed(
  () => !loading.value && (loadFailed.value || (data.value !== null && data.value.configured && !data.value.connected))
)
const showUnconfigured = computed(
  () => !loading.value && !showOffline.value && data.value !== null && !data.value.configured
)
const showEmpty = computed(
  () =>
    !loading.value &&
    !showOffline.value &&
    !showUnconfigured.value &&
    data.value !== null &&
    data.value.connected &&
    items.value.length === 0
)
const showResultsMeta = computed(
  () => !loading.value && data.value !== null && data.value.connected && items.value.length > 0
)

// Drives the out-in swap between states and between the movie/series tabs:
// the current grid fades out fully before the next one fades in.
const contentKey = computed(() => {
  if (loading.value) return 'loading'
  if (showOffline.value) return 'offline'
  if (showUnconfigured.value) return 'unconfigured'
  if (showEmpty.value) return 'empty'
  if (visibleItems.value.length === 0) return `no-results-${activeType.value}`
  // No page suffix: pagination, sort and search changes stay inside the
  // TransitionGroup so cards glide between positions instead of the whole
  // grid remounting through the out-in swap.
  return `grid-${activeType.value}`
})

function cardType(item: LibraryItem): 'movie' | 'tv' {
  return item.type === 'movie' ? 'movie' : 'tv'
}

function metaLine(item: LibraryItem): string {
  const parts: string[] = []
  if (item.year !== null) parts.push(String(item.year))
  if (item.type === 'movie' && item.runtimeMinutes !== null) {
    parts.push(t('library.minutes', { count: item.runtimeMinutes }))
  }
  if (item.type === 'series' && item.episodeCount !== null) {
    parts.push(t('library.episodeShort', { count: item.episodeCount }))
  }
  if (parts.length === 0) parts.push(t(item.type === 'movie' ? 'library.movies' : 'library.series'))
  return parts.join(' · ')
}

function openItem(item: LibraryItem) {
  if (item.tmdbId !== null) {
    goToItem({ id: item.tmdbId, type: cardType(item) })
    return
  }
  void navigateTo({ path: '/browse', query: { q: item.title, type: cardType(item) } })
}

function onSortChange(value: unknown) {
  if (!isLibrarySortKey(value)) return
  sort.value = value
  direction.value = defaultLibraryDirection(value)
}

function toggleDirection() {
  direction.value = direction.value === 'asc' ? 'desc' : 'asc'
}

async function loadLibrary(force = false) {
  if (force) refreshing.value = true
  else loading.value = true

  try {
    data.value = await $fetch<LibraryResponse>('/api/library', {
      query: force ? { force: '1' } : undefined
    })
    loadFailed.value = false
  } catch (error) {
    if (data.value === null) loadFailed.value = true
    if (force) {
      toast.add({ title: t('common.error'), description: describeApiError(error, t).description, color: 'error' })
    }
  } finally {
    loading.value = false
    refreshing.value = false
  }
}

async function refreshLibrary() {
  if (refreshing.value) return
  await loadLibrary(true)
}

// The toolbar pins below the mobile header and flush to the viewport on desktop.
// Measuring the header keeps the offset correct across breakpoints and locale
// changes instead of hard-coding the mobile header height.
const sentinelRef = ref<HTMLElement | null>(null)
const stuck = ref(false)
const mobileTop = ref(0)
const isMobileBar = computed(() => smallerThan('lg'))
const barTopStyle = computed(() =>
  isMobileBar.value && mobileTop.value > 0 ? { top: `${mobileTop.value}px` } : undefined
)
// The sentinel sits directly above the bar, so the observer line only needs the
// bar's own 1px height to fire exactly when the toolbar pins.
const TOOLBAR_REST_GAP = 1
let observer: IntersectionObserver | null = null

function measureHeader() {
  const header = document.querySelector<HTMLElement>('[data-mobile-header]')
  mobileTop.value = header !== null ? header.getBoundingClientRect().bottom : 0
}

function createObserver() {
  observer?.disconnect()
  const sentinel = sentinelRef.value
  if (sentinel === null) return

  const offset = (isMobileBar.value ? mobileTop.value : 0) + TOOLBAR_REST_GAP
  observer = new IntersectionObserver(
    (entries) => {
      const entry = entries[0]
      stuck.value = entry !== undefined && !entry.isIntersecting
    },
    { rootMargin: `-${offset}px 0px 0px 0px`, threshold: 0 }
  )
  observer.observe(sentinel)
}

onMounted(() => {
  void loadLibrary()
  measureHeader()
  createObserver()

  // The panel starts expanded on tablet/desktop; enable its transition only
  // after that first paint so the breakpoint correction does not animate.
  void nextTick(() => {
    requestAnimationFrame(() => {
      panelAnimated.value = true
    })
  })
})

watch(isMobileBar, () => {
  measureHeader()
  createObserver()
})
watch(mobileTop, createObserver)

onUnmounted(() => {
  observer?.disconnect()
})
</script>

<style scoped>
.library-filter-panel {
  display: grid;
  grid-template-rows: 0fr;
}

.library-filter-panel-open {
  grid-template-rows: 1fr;
}

.library-filter-panel > div {
  min-height: 0;
}

.library-filter-panel-anim {
  transition: grid-template-rows 0.25s ease;
}

@media (prefers-reduced-motion: reduce) {
  .library-filter-panel-anim {
    transition: none;
  }
}
</style>
