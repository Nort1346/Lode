<script setup lang="ts">
import type { MediaCarouselItem } from '~/types/media'
import type { Download } from '~/types/downloads'
import type { WishlistItem } from '~/types/wishlist'
import { formatSpeed, formatSize, getTorrentQuality, useQualityConfig } from '~/composables/useTorrentUtils'
import { useEtaTracker } from '~/composables/useEtaTracker'
import { getDownloadBrowsePath } from '~/utils/download-route'

definePageMeta({
  middleware: 'auth'
})

const { user } = useUserSession()
const { data: me } = useFetch('/api/user/me')
const { t, locale } = useI18n()
const { confirm } = useConfirmDialog()
const toast = useToast()
const { tmdbBlocked } = useServiceHealth()

useSeoMeta({
  title: () => `${t('dashboard.title')} | ${t('seo.title')}`
})

const stats = ref({
  activeTorrents: 0,
  downloadsToday: 0,
  completedToday: 0
})

const activeList = ref<Download[]>([])
const activeDownloads = computed(() => activeList.value)
const loading = ref(true)
const cancelling = ref<string | null>(null)
// Server defaults (server/api/prep-config.get.ts): countdown off, 30 s delay.
const prepDelaySeconds = ref(30)
const prepCountdownEnabled = ref(false)

async function fetchPrepConfig() {
  try {
    const data = await $fetch<{ enabled: boolean; delaySeconds: number }>('/api/prep-config')
    prepDelaySeconds.value = data.delaySeconds
    prepCountdownEnabled.value = data.enabled
  } catch {
    // keep defaults
  }
}

let fetchInFlight = false
let lastFetchOk = true

async function fetchData() {
  // Skip polls while one is still in flight so a slow response cannot clobber newer data
  if (fetchInFlight) return
  fetchInFlight = true
  try {
    const [statsRes, listRes] = await Promise.all([
      $fetch<{ active: number; createdSince: number; completedSince: number }>('/api/torrents/stats'),
      $fetch<{ downloads: Download[] }>('/api/torrents/list?status=checking,downloading,paused,completed&limit=50')
    ])
    stats.value = {
      activeTorrents: statsRes.active,
      downloadsToday: statsRes.createdSince,
      completedToday: statsRes.completedSince
    }
    // A completed row is still "active" while its preparation (library import
    // and ready countdown) has not settled: notifiedAt is what ends that
    // phase, so only prepared rows stay in the list.
    activeList.value = (listRes.downloads ?? []).filter((dl) => dl.status !== 'completed' || dl.notifiedAt === null)
    lastFetchOk = true
  } catch (e: unknown) {
    // Keep previous data on failure; toast only on the first failure so the poll loop does not spam
    if (lastFetchOk) {
      toast.add({ title: t('download.error'), description: describeApiError(e, t).description, color: 'error' })
    }
    lastFetchOk = false
  } finally {
    fetchInFlight = false
    loading.value = false
  }
}

onMounted(() => {
  void fetchPrepConfig()
  void fetchData()
})

const { lastNotification } = useNotifications()

// Same rule as the downloads page: the ready notification and the row must
// flip together. The server sets notifiedAt in the same pass that pushes this
// SSE event, so a prepared download leaves the list on the event instead of
// on the next poll.
watch(lastNotification, (n) => {
  if (n === null) return
  const downloadId = n.data?.downloadId
  if (typeof downloadId !== 'string' || !markDownloadReady(activeList.value, n)) return
  activeList.value = activeList.value.filter((dl) => dl.id !== downloadId)
})

// Only a live byte copy needs the fast cadence: the fixed wait advances on the
// regular 3 s poll, so a plain wait stays there too.
const hasActivePrep = computed(() =>
  activeList.value.some((dl) => dl.status === 'completed' && dl.notifiedAt === null && Boolean(dl.organizeProgress))
)

const IDLE_POLL_MS = 3000
const PREP_POLL_MS = 1000

let intervalId: ReturnType<typeof setInterval> | undefined
function startPolling() {
  if (intervalId) clearInterval(intervalId)
  intervalId = setInterval(
    () => {
      void fetchData()
    },
    hasActivePrep.value ? PREP_POLL_MS : IDLE_POLL_MS
  )
}

onMounted(startPolling)
watch(hasActivePrep, startPolling)
onUnmounted(() => {
  if (intervalId) clearInterval(intervalId)
})

const { data: trendingData } = useLazyFetch('/api/browse/trending', {
  query: computed(() => ({ locale: locale.value }))
})
const trendingItems = computed<MediaCarouselItem[]>(() => trendingData.value?.items ?? [])

const { data: popularData } = useLazyFetch('/api/browse/popular', {
  query: computed(() => ({ locale: locale.value }))
})
const popularMovies = computed(
  () =>
    (popularData.value?.movies ?? []).map((m: Record<string, unknown>) => ({
      ...m,
      type: 'movie' as const,
      logoUrl: null
    })) as MediaCarouselItem[]
)
const popularTvShows = computed(
  () =>
    (popularData.value?.tv ?? []).map((m: Record<string, unknown>) => ({
      ...m,
      type: 'tv' as const,
      logoUrl: null
    })) as MediaCarouselItem[]
)

const { data: topRatedData, pending: topRatedPending } = useLazyFetch('/api/browse/top-rated', {
  query: computed(() => ({ locale: locale.value }))
})
const topRatedMovies = computed(
  () =>
    (topRatedData.value?.movies ?? []).map((m: Record<string, unknown>) => ({
      ...m,
      type: 'movie' as const,
      logoUrl: null
    })) as MediaCarouselItem[]
)

const { data: wishlistData } = useLazyFetch<{ items: WishlistItem[] }>('/api/wishlist')
const wishlistPreview = computed(() => (wishlistData.value?.items ?? []).slice(0, 8))

const homeGenres = [
  { id: 28, mediaType: 'movie' as const, labelKey: 'browse.action' },
  { id: 18, mediaType: 'tv' as const, labelKey: 'browse.drama' },
  { id: 878, mediaType: 'movie' as const, labelKey: 'browse.scifi' }
]
const genreItems = reactive<Record<string, MediaCarouselItem[]>>({})
const genrePending = reactive<Record<string, boolean>>({})

async function loadHomeGenres() {
  for (const g of homeGenres) {
    const key = `${g.mediaType}-${g.id}`
    genrePending[key] = true
    try {
      const res = await $fetch<{ items: MediaCarouselItem[] }>('/api/browse/genre', {
        query: { genreId: g.id, mediaType: g.mediaType, locale: locale.value }
      })
      genreItems[key] = res.items ?? []
    } catch {
      genreItems[key] = []
    } finally {
      genrePending[key] = false
    }
  }
}

onMounted(() => {
  void loadHomeGenres()
})
watch(locale, () => {
  void loadHomeGenres()
})

function goToItem(item: { id: number; type: 'movie' | 'tv' }) {
  void navigateTo(item.type === 'movie' ? `/browse/movie/${item.id}` : `/browse/tv/${item.id}`)
}

function goToDownloads() {
  void navigateTo('/dashboard/downloads')
}

function scrollToActiveDownloads() {
  document.getElementById('active-downloads')?.scrollIntoView({ behavior: 'smooth' })
}

async function cancelTorrent(dl: Download) {
  const confirmed = await confirm({
    title: t('download.confirmTitle'),
    description: t('download.confirmDelete'),
    confirmLabel: t('download.delete'),
    cancelLabel: t('common.cancel')
  })
  if (!confirmed) return

  cancelling.value = dl.id
  try {
    await $fetch(`/api/torrents/${dl.id}`, { method: 'DELETE' })
    await fetchData()
  } catch (e: unknown) {
    toast.add({ title: t('download.error'), description: describeApiError(e, t).description, color: 'error' })
  } finally {
    cancelling.value = null
  }
}

function getDisplayName(dl: Download): string {
  return dl.label || dl.torrentName || dl.magnetLink.substring(0, 60) + '...'
}

// Whole-row navigation: on phones there is no hover or separate details link.
function openDownload(dl: Download) {
  const path = getDownloadBrowsePath(dl)
  if (path !== null) void navigateTo(path)
}

const canSubmit = computed(() => me.value?.canSubmit === true || user.value?.role === 'admin')

const { qualityConfig } = useQualityConfig()
const { etaState, etaLabel } = useEtaTracker()

function formatPrepTime(dl: Download): string {
  if (!prepCountdownEnabled.value || prepDelaySeconds.value <= 0) return t('downloads.prepReady')
  const startedAt = dl.prepStartedAt ?? dl.completedAt
  if (startedAt === null || startedAt === '') return ''
  const elapsed = (Date.now() - new Date(startedAt).getTime()) / 1000
  const remaining = Math.max(0, prepDelaySeconds.value - elapsed)
  if (remaining <= 0) return t('downloads.prepReady')
  if (remaining < 60) return t('downloads.prepRemainingSec', { s: Math.ceil(remaining) })
  return t('downloads.prepRemainingMin', { m: Math.ceil(remaining / 60) })
}

function prepDetail(dl: Download): string {
  const progress = dl.organizeProgress
  if (progress) {
    return `${formatSize(progress.copiedBytes)} / ${formatSize(progress.totalBytes)} · ${formatSpeed(
      progress.speedBytesPerSecond
    )}`
  }
  return formatPrepTime(dl)
}

const statusColors: Record<string, string> = {
  checking: 'bg-teal-500/15 text-teal-700 dark:text-teal-400',
  downloading: 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-400',
  completed: 'bg-green-500/15 text-green-700 dark:text-green-400',
  pending: 'bg-amber-500/15 text-amber-700 dark:text-amber-400',
  failed: 'bg-red-500/15 text-red-700 dark:text-red-400',
  disk_full: 'bg-orange-500/15 text-orange-700 dark:text-orange-400',
  paused: 'bg-purple-500/15 text-purple-700 dark:text-purple-400',
  removed: 'bg-zinc-500/15 text-zinc-500 dark:text-zinc-500'
}

const savePathLabels = computed<Record<string, string>>(() => ({
  movies: t('common.savePath_movies'),
  series: t('common.savePath_series'),
  games: t('common.savePath_games'),
  music: t('common.savePath_music'),
  books: t('common.savePath_books')
}))
</script>

<template>
  <div>
    <h1 class="sr-only">{{ t('dashboard.title') }}</h1>

    <div v-reveal class="relative block -mx-4 -mt-4 w-[calc(100%+2rem)] max-w-none lg:-mx-6 lg:-mt-6 lg:w-[calc(100%+3rem)]">
      <HeroSection :trending-items="trendingItems" />
      <div
        class="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center justify-end gap-2 p-4 lg:p-6"
        @click.stop
      >
        <UButton
          v-if="canSubmit"
          to="/dashboard/submit"
          icon="i-lucide-plus-circle"
          :label="t('nav.submit')"
          size="sm"
          color="neutral"
          variant="solid"
          class="pointer-events-auto bg-black/40 text-white backdrop-blur-md hover:bg-black/60 active:bg-black/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
        />
        <UButton
          to="/browse"
          icon="i-lucide-search"
          :label="t('dashboard.browse')"
          size="sm"
          class="pointer-events-auto bg-black/40 text-white backdrop-blur-md hover:bg-black/60 active:bg-black/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
        />
      </div>
    </div>

    <ServiceHealthBanner class="mt-6" />

    <div
      v-reveal
      class="mt-6 mb-8 grid grid-cols-3 overflow-hidden rounded-2xl border border-zinc-200/80 bg-white shadow-xl shadow-black/5 dark:border-white/10 dark:bg-zinc-900 sm:mb-10"
    >
      <button
        type="button"
        class="reveal-delay-1 flex flex-col gap-0.5 p-3 text-left transition-colors hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-500 sm:p-5 dark:hover:bg-white/5"
        @click="scrollToActiveDownloads"
      >
        <span class="flex items-center gap-2">
          <UIcon name="i-lucide-download" class="hidden h-4 w-4 text-amber-600 sm:block dark:text-amber-400" />
          <span class="text-2xl font-extrabold text-zinc-900 tabular-nums sm:text-3xl dark:text-white">
            {{ stats.activeTorrents }}
          </span>
        </span>
        <span class="truncate text-xs text-zinc-500 dark:text-zinc-400">
          {{ user?.role === 'admin' ? t('dashboard.activeTorrentsAll') : t('dashboard.activeTorrents') }}
        </span>
        <span class="hidden text-xs text-zinc-400 sm:block dark:text-zinc-500">
          {{ t('common.limit') }}: {{ user?.activeTorrentLimit }}
        </span>
      </button>

      <button
        type="button"
        class="reveal-delay-2 flex flex-col gap-0.5 border-x border-zinc-200/80 p-3 text-left transition-colors hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-500 sm:p-5 dark:border-white/10 dark:hover:bg-white/5"
        @click="goToDownloads"
      >
        <span class="flex items-center gap-2">
          <UIcon name="i-lucide-clock" class="hidden h-4 w-4 text-cyan-600 sm:block dark:text-cyan-400" />
          <span class="text-2xl font-extrabold text-zinc-900 tabular-nums sm:text-3xl dark:text-white">
            {{ stats.downloadsToday }}
          </span>
        </span>
        <span class="truncate text-xs text-zinc-500 dark:text-zinc-400">
          {{ user?.role === 'admin' ? t('dashboard.downloadsTodayAll') : t('dashboard.downloadsToday') }}
        </span>
        <span class="hidden text-xs text-zinc-400 sm:block dark:text-zinc-500">
          {{ t('common.limit') }}: {{ user?.dailyDownloadLimit }}
        </span>
      </button>

      <button
        type="button"
        class="reveal-delay-3 flex flex-col gap-0.5 p-3 text-left transition-colors hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-500 sm:p-5 dark:hover:bg-white/5"
        @click="goToDownloads"
      >
        <span class="flex items-center gap-2">
          <UIcon name="i-lucide-check-circle" class="hidden h-4 w-4 text-green-600 sm:block dark:text-green-400" />
          <span class="text-2xl font-extrabold text-zinc-900 tabular-nums sm:text-3xl dark:text-white">
            {{ stats.completedToday }}
          </span>
        </span>
        <span class="truncate text-xs text-zinc-500 dark:text-zinc-400">
          {{ user?.role === 'admin' ? t('dashboard.completedAll') : t('dashboard.completed') }}
        </span>
        <span class="hidden text-xs text-zinc-400 sm:block dark:text-zinc-500">
          {{ t('dashboard.maxSize') }}: {{ user?.maxTorrentSizeGb }}GB
        </span>
      </button>
    </div>

    <section id="active-downloads" v-reveal class="mb-10 scroll-mt-16">
      <div class="mb-4 flex items-center justify-between gap-3">
        <h2 class="flex items-center gap-2 text-lg font-semibold text-zinc-900 dark:text-white">
          {{ t('dashboard.activeTorrents') }}
          <span
            v-if="activeDownloads.length > 0"
            class="rounded-full bg-amber-500/10 px-2 py-0.5 text-xs font-semibold text-amber-700 tabular-nums dark:text-amber-400"
          >
            {{ activeDownloads.length }}
          </span>
        </h2>
        <UButton
          to="/dashboard/downloads"
          variant="ghost"
          size="sm"
          :label="t('dashboard.myDownloads')"
          trailing-icon="i-lucide-arrow-right"
        />
      </div>

      <div v-if="loading && activeDownloads.length === 0" class="flex justify-center py-8">
        <UIcon name="i-lucide-loader-2" class="w-8 h-8 text-amber-500 dark:text-amber-400 animate-spin" />
      </div>

      <div
        v-else-if="activeDownloads.length === 0"
        class="rounded-2xl border border-dashed border-zinc-300 px-6 py-10 text-center dark:border-white/10"
      >
        <UIcon name="i-lucide-inbox" class="mx-auto mb-3 h-12 w-12 opacity-40 text-zinc-400 dark:text-zinc-500" />
        <p class="text-zinc-500 dark:text-zinc-400">{{ t('dashboard.noActive') }}</p>
        <UButton to="/browse" icon="i-lucide-search" :label="t('dashboard.browse')" class="mt-4" />
      </div>

      <div class="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-4 pt-1 scrollbar-hide sm:-mx-6 sm:px-6">
        <article
          v-for="dl in activeDownloads"
          :key="dl.id"
          class="group w-44 shrink-0 snap-start sm:w-52"
          :role="getDownloadBrowsePath(dl) !== null ? 'link' : undefined"
          :tabindex="getDownloadBrowsePath(dl) !== null ? 0 : undefined"
          :aria-label="
            getDownloadBrowsePath(dl) !== null
              ? t('download.viewDetails', { title: getDisplayName(dl) })
              : undefined
          "
          :class="
            getDownloadBrowsePath(dl) !== null
              ? 'cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2'
              : ''
          "
          @click="openDownload(dl)"
          @keydown.enter.prevent="openDownload(dl)"
          @keydown.space.prevent="openDownload(dl)"
        >
          <div class="relative aspect-2/3 overflow-hidden rounded-xl bg-zinc-200 shadow-md dark:bg-white/5 dark:shadow-black/20">
            <img
              v-if="dl.posterUrl"
              :src="dl.posterUrl"
              :alt="dl.label"
              class="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
              loading="lazy"
            />
            <div v-else class="flex h-full w-full items-center justify-center">
              <UIcon name="i-lucide-film" class="h-10 w-10 text-zinc-300 dark:text-zinc-600" />
            </div>

            <span
              class="absolute top-2 left-2 rounded-md px-2 py-0.5 text-xs font-semibold backdrop-blur-sm"
              :class="statusColors[dl.status]"
            >
              {{ t(`common.status_${dl.status}`) }}
            </span>

            <UButton
              v-if="dl.status === 'downloading' || dl.status === 'pending' || dl.status === 'paused' || dl.status === 'checking'"
              icon="i-lucide-trash-2"
              color="error"
              :variant="dl.status === 'downloading' && getTorrentQuality(dl) !== 'ok' ? 'solid' : 'ghost'"
              size="xs"
              icon-only
              :aria-label="dl.status === 'downloading' && getTorrentQuality(dl) !== 'ok' ? t('common.deleteBad') : t('download.delete')"
              :loading="cancelling === dl.id"
              class="absolute top-2 right-2"
              @click.stop="cancelTorrent(dl)"
              @keydown.stop
            />

            <span
              v-if="dl.status === 'downloading' || dl.status === 'paused' || dl.status === 'checking'"
              class="absolute right-2 bottom-3 rounded-md bg-black/70 px-2 py-0.5 text-xs font-bold text-white tabular-nums"
            >
              {{ dl.progress.toFixed(0) }}%
            </span>
            <div
              v-if="dl.status === 'downloading' || dl.status === 'paused' || dl.status === 'checking'"
              class="absolute inset-x-0 bottom-0 h-1.5 bg-black/50"
            >
              <div
                class="h-full transition-[width] duration-1000 ease-linear"
                :class="dl.status === 'checking' ? 'bg-teal-500' : qualityConfig[getTorrentQuality(dl)].bar"
                :style="{ width: `${Math.max(dl.progress, 0.5)}%` }"
              />
            </div>
          </div>

          <div class="mt-2 space-y-1">
            <p
              class="flex min-w-0 items-center gap-1 text-sm font-medium text-zinc-900 dark:text-white"
              :class="getDownloadBrowsePath(dl) !== null ? 'group-hover:underline group-focus-visible:underline' : ''"
            >
              <span class="truncate">{{ getDisplayName(dl) }}</span>
              <UIcon
                v-if="getDownloadBrowsePath(dl) !== null"
                name="i-lucide-chevron-right"
                class="size-4 shrink-0 text-zinc-400 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-zinc-600 dark:text-zinc-500 dark:group-hover:text-zinc-300"
              />
            </p>
            <p v-if="dl.torrentName && dl.torrentName !== dl.label" class="truncate text-xs text-zinc-400 dark:text-zinc-500">
              {{ dl.torrentName }}
            </p>

            <div class="flex items-center gap-1.5 pt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
              <span v-if="dl.numSeeds > 0 && dl.status !== 'checking'">
                <UIcon name="i-lucide-arrow-up" class="inline size-3" />{{ dl.numSeeds }}
              </span>
              <span v-if="dl.numLeechs > 0 && dl.status !== 'checking'">
                <UIcon name="i-lucide-arrow-down" class="inline size-3" />{{ dl.numLeechs }}
              </span>
              <span v-if="dl.status !== 'paused' && dl.status !== 'checking' && dl.status !== 'completed'">
                {{ t('common.eta') }}:
                <span
                  :class="
                    etaState(dl) === 'collecting'
                      ? 'animate-pulse font-medium text-amber-600 dark:text-amber-400'
                      : 'font-medium text-zinc-900 dark:text-white'
                  "
                >
                  {{ etaLabel(dl) }}
                </span>
              </span>
            </div>

            <div
              v-if="dl.status !== 'checking' && dl.status !== 'completed'"
              class="flex items-center justify-between text-xs text-zinc-400 dark:text-zinc-500"
            >
              <span>↓ {{ formatSpeed(dl.downloadSpeed) }} · ↑ {{ formatSpeed(dl.uploadSpeed) }}</span>
              <span>{{ formatSize(dl.downloadedBytes) }} / {{ formatSize(dl.sizeBytes) }}</span>
            </div>

            <div v-if="dl.status === 'completed'" class="space-y-1">
              <PrepProgress :download="dl" :delay-seconds="prepDelaySeconds" :countdown-enabled="prepCountdownEnabled" />
              <div class="flex items-center justify-between text-xs text-zinc-400 dark:text-zinc-500">
                <span>{{ prepDetail(dl) }}</span>
                <span v-if="dl.organizeProgress"
                  >{{ dl.organizeProgress.filesDone }}/{{ dl.organizeProgress.filesTotal }}</span
                >
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-1.5 pt-1">
              <span v-if="dl.username" class="rounded-full bg-zinc-100 px-2 py-0.5 text-xs text-zinc-600 dark:bg-white/10 dark:text-zinc-400">
                @{{ dl.username }}
              </span>
              <span class="rounded-full bg-amber-500/10 px-2 py-0.5 text-xs text-amber-700 dark:text-amber-400">
                {{ savePathLabels[dl.savePath] || dl.savePath }}
              </span>
              <span
                v-if="dl.resolution || dl.indexerName"
                class="rounded-full bg-zinc-100 px-2 py-0.5 text-xs text-zinc-600 dark:bg-white/10 dark:text-zinc-400"
              >
                {{ [dl.resolution, dl.indexerName].filter(Boolean).join(' · ') }}
              </span>
              <span
                v-if="dl.status === 'completed' && dl.organizeStatus === 'done'"
                class="rounded-full bg-green-500/15 px-2 py-0.5 text-xs text-green-700 dark:text-green-400"
              >
                {{ t('download.organizeDone') }}
              </span>
              <span
                v-if="dl.status === 'completed' && dl.organizeStatus === 'failed'"
                class="rounded-full bg-red-500/15 px-2 py-0.5 text-xs text-red-700 dark:text-red-400"
                :title="dl.organizeError ?? undefined"
              >
                {{ t('download.organizeFailed') }}
              </span>
              <span
                v-if="getTorrentQuality(dl) !== 'ok' && dl.status === 'downloading'"
                class="rounded-full px-2 py-0.5 text-xs"
                :class="qualityConfig[getTorrentQuality(dl)].badge"
              >
                {{ qualityConfig[getTorrentQuality(dl)].badgeText }}
              </span>
            </div>
          </div>
        </article>
      </div>
    </section>

    <div v-reveal class="mb-8">
      <RequestCarousel />
    </div>

    <section v-if="wishlistPreview.length > 0" v-reveal class="mb-8">
      <div class="mb-1 flex items-center justify-between gap-3">
        <h2 class="flex items-center gap-2 text-lg font-semibold text-zinc-900 dark:text-white">
          <UIcon name="i-lucide-heart" class="size-5 text-rose-500" />
          {{ t('wishlist.title') }}
        </h2>
        <UButton
          to="/dashboard/wishlist"
          variant="ghost"
          size="sm"
          :label="t('nav.wishlist')"
          trailing-icon="i-lucide-arrow-right"
        />
      </div>
      <div class="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-4 pt-1 scrollbar-hide sm:-mx-6 sm:px-6">
        <button
          v-for="item in wishlistPreview"
          :key="item.id"
          type="button"
          class="group w-32 shrink-0 snap-start text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2 sm:w-40"
          @click="goToItem({ id: item.mediaId, type: item.mediaType })"
        >
          <div class="relative aspect-2/3 overflow-hidden rounded-xl bg-zinc-200 shadow-md dark:bg-white/5 dark:shadow-black/20">
            <img
              v-if="item.mediaPoster"
              :src="item.mediaPoster"
              :alt="item.mediaTitle"
              width="342"
              height="513"
              loading="lazy"
              class="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
            />
            <div v-else class="flex h-full w-full items-center justify-center">
              <UIcon name="i-lucide-film" class="size-10 text-zinc-300 dark:text-zinc-600" />
            </div>
            <span
              class="absolute top-2 left-2 flex items-center rounded-md px-2 py-0.5 text-xs font-semibold backdrop-blur-sm"
              :class="item.mediaType === 'movie' ? 'bg-blue-500/80 text-white' : 'bg-purple-500/80 text-white'"
            >
              {{ item.mediaType === 'movie' ? t('mediaCard.movie') : t('mediaCard.tv') }}
            </span>
          </div>
          <p class="mt-2 line-clamp-1 text-sm font-medium text-zinc-900 group-hover:underline dark:text-white">
            {{ item.mediaTitle }}
          </p>
        </button>
      </div>
    </section>

    <div v-reveal="1" class="mb-8">
      <MediaCarousel :title="t('dashboard.trendingNow')" :items="trendingItems" @item-click="goToItem" />
    </div>
    <div v-reveal="2" class="mb-8">
      <MediaCarousel :title="t('browse.popularMovies')" :items="popularMovies" @item-click="goToItem" />
    </div>
    <div v-reveal="3" class="mb-8">
      <MediaCarousel :title="t('browse.popularTv')" :items="popularTvShows" @item-click="goToItem" />
    </div>
    <div v-reveal class="mb-8">
      <MediaCarousel
        :title="t('browse.topRated')"
        :items="topRatedMovies"
        :loading="topRatedPending"
        @item-click="goToItem"
      />
    </div>
    <div v-for="g in homeGenres" :key="`${g.mediaType}-${g.id}`" v-reveal class="mb-8">
      <MediaCarousel
        :title="t(g.labelKey)"
        :items="genreItems[`${g.mediaType}-${g.id}`] ?? []"
        :loading="genrePending[`${g.mediaType}-${g.id}`]"
        @item-click="goToItem"
      />
    </div>

    <!-- Blocking dialog while the metadata service is unavailable -->
    <ServiceHealthModal v-if="tmdbBlocked" service="tmdb" />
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
