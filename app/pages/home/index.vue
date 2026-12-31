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

// Rows created before the w342 switch still store a w185 URL; upscale those
// on the fly so the 240px card does not stretch a 185px image.
function posterSrc(url: string | null): string | null {
  return url?.replace('/w185/', '/w342/') ?? null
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

const statusDotColors: Record<string, string> = {
  checking: 'bg-teal-400',
  downloading: 'bg-cyan-400',
  completed: 'bg-green-400',
  pending: 'bg-amber-400',
  failed: 'bg-red-400',
  disk_full: 'bg-orange-400',
  paused: 'bg-purple-400',
  removed: 'bg-zinc-400'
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

    <div v-reveal>
      <HomeStatsStrip
        :stats="stats"
        :is-admin="user?.role === 'admin'"
        :active-torrent-limit="user?.activeTorrentLimit"
        :daily-download-limit="user?.dailyDownloadLimit"
        :max-torrent-size-gb="user?.maxTorrentSizeGb"
        @scroll-active="scrollToActiveDownloads"
        @go-downloads="goToDownloads"
      />
    </div>

    <section id="active-downloads" v-reveal class="mb-10 scroll-mt-16">
      <div class="mb-4 flex items-center justify-between gap-3">
        <h2 class="flex min-w-0 items-center gap-2 text-lg font-semibold text-zinc-900 dark:text-white">
          <span class="truncate">{{ t('dashboard.activeTorrents') }}</span>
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
          class="shrink-0"
          :label="t('dashboard.myDownloads')"
          trailing-icon="i-lucide-arrow-right"
        />
      </div>

      <div v-if="loading && activeDownloads.length === 0" class="flex justify-center py-8" aria-hidden="true">
        <div
          class="logo-shine h-1.5 w-40 rounded-full bg-gradient-to-r from-zinc-200 via-zinc-100 to-zinc-200 bg-[length:200%_100%] motion-reduce:animate-none dark:from-zinc-700 dark:via-zinc-600 dark:to-zinc-700"
        />
      </div>

      <div
        v-else-if="activeDownloads.length === 0"
        class="rounded-2xl border border-dashed border-zinc-300 px-6 py-10 text-center dark:border-white/10"
      >
        <UIcon name="i-lucide-inbox" class="mx-auto mb-3 h-12 w-12 opacity-40 text-zinc-400 dark:text-zinc-500" />
        <p class="text-zinc-500 dark:text-zinc-400">{{ t('dashboard.noActive') }}</p>
        <UButton to="/browse" icon="i-lucide-search" :label="t('dashboard.browse')" class="mt-4" />
      </div>

      <div class="-mx-4 flex snap-x snap-mandatory scroll-px-6 gap-4 overflow-x-auto px-6 pb-4 pt-1 scrollbar-hide sm:-mx-6 sm:px-6">
        <article
          v-for="dl in activeDownloads"
          :key="dl.id"
          class="group flex w-[calc(100vw-3rem)] shrink-0 snap-start overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm transition-shadow duration-200 hover:shadow-lg dark:border-white/10 dark:bg-zinc-900/60 sm:block sm:w-60"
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
          <div class="relative aspect-2/3 w-20 shrink-0 overflow-hidden bg-zinc-200 sm:w-full dark:bg-white/5">
            <img
              v-if="posterSrc(dl.posterUrl)"
              :src="posterSrc(dl.posterUrl)"
              :alt="dl.label"
              width="342"
              height="513"
              class="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
              loading="lazy"
            />
            <div v-else class="flex h-full w-full items-center justify-center">
              <UIcon name="i-lucide-film" class="h-10 w-10 text-zinc-300 dark:text-zinc-600" />
            </div>
            <div class="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-linear-to-t from-black/55 to-transparent" />

            <span
              class="absolute top-2 left-2 hidden items-center gap-1.5 rounded-full bg-black/65 px-2.5 py-1 text-xs font-semibold text-white shadow-sm backdrop-blur-sm sm:inline-flex"
            >
              <span class="size-1.5 shrink-0 rounded-full" :class="statusDotColors[dl.status] ?? 'bg-zinc-400'" />
              {{ t(`common.status_${dl.status}`) }}
            </span>

            <UButton
              v-if="dl.status === 'downloading' || dl.status === 'pending' || dl.status === 'paused' || dl.status === 'checking'"
              icon="i-lucide-trash-2"
              color="neutral"
              variant="solid"
              size="xs"
              icon-only
              :aria-label="dl.status === 'downloading' && getTorrentQuality(dl) !== 'ok' ? t('common.deleteBad') : t('download.delete')"
              :loading="cancelling === dl.id"
              class="absolute top-2 right-2 shadow-sm"
              :class="dl.status === 'downloading' && getTorrentQuality(dl) !== 'ok' ? 'bg-red-600 text-white' : 'bg-black/60 text-white hover:bg-black/80'"
              @click.stop="cancelTorrent(dl)"
              @keydown.stop
            />
          </div>

          <div class="min-w-0 flex-1 space-y-2 p-3 sm:space-y-3 sm:p-4">
            <p class="flex items-center gap-1.5 text-xs font-semibold text-zinc-500 dark:text-zinc-400 sm:hidden">
              <span class="size-1.5 shrink-0 rounded-full" :class="statusDotColors[dl.status] ?? 'bg-zinc-400'" />
              {{ t(`common.status_${dl.status}`) }}
            </p>
            <div class="min-w-0">
              <p
                class="flex min-w-0 items-center gap-1 text-sm font-semibold text-zinc-900 dark:text-white"
                :class="getDownloadBrowsePath(dl) !== null ? 'group-hover:underline group-focus-visible:underline' : ''"
              >
                <span class="truncate">{{ getDisplayName(dl) }}</span>
                <UIcon
                  v-if="getDownloadBrowsePath(dl) !== null"
                  name="i-lucide-chevron-right"
                  class="size-4 shrink-0 text-zinc-400 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-zinc-600 dark:text-zinc-500 dark:group-hover:text-zinc-300"
                />
              </p>
              <p v-if="dl.torrentName && dl.torrentName !== dl.label" class="mt-0.5 truncate text-xs text-zinc-400 dark:text-zinc-500">
                {{ dl.torrentName }}
              </p>
            </div>

            <div v-if="dl.status === 'downloading' || dl.status === 'paused' || dl.status === 'checking'" class="space-y-1.5">
              <div class="flex items-baseline justify-between gap-3 text-xs tabular-nums">
                <span class="font-semibold text-zinc-900 dark:text-white">{{ dl.progress.toFixed(0) }}%</span>
                <span v-if="dl.status !== 'paused' && dl.status !== 'checking'" class="text-zinc-500 dark:text-zinc-400">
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
              <div class="h-2 overflow-hidden rounded-full bg-zinc-200 dark:bg-white/10">
                <div
                  class="h-full rounded-full transition-[width] duration-1000 ease-linear"
                  :class="dl.status === 'checking' ? 'bg-teal-500' : qualityConfig[getTorrentQuality(dl)].bar"
                  :style="{ width: `${Math.max(dl.progress, 0.5)}%` }"
                />
              </div>
            </div>

            <div
              v-if="dl.status !== 'checking' && dl.status !== 'completed'"
              class="rounded-xl bg-zinc-100 px-3 py-2.5 dark:bg-white/5"
            >
              <div class="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs tabular-nums">
                <span v-if="dl.numSeeds > 0" class="inline-flex items-center gap-1 text-zinc-500 dark:text-zinc-400">
                  <UIcon name="i-lucide-arrow-up" class="size-3.5 text-emerald-600 dark:text-emerald-400" />
                  {{ dl.numSeeds }}
                </span>
                <span v-if="dl.numLeechs > 0" class="inline-flex items-center gap-1 text-zinc-500 dark:text-zinc-400">
                  <UIcon name="i-lucide-arrow-down" class="size-3.5 text-sky-600 dark:text-sky-400" />
                  {{ dl.numLeechs }}
                </span>
                <span class="inline-flex items-center gap-1.5 whitespace-nowrap text-zinc-500 dark:text-zinc-400">
                  <UIcon name="i-lucide-download" class="size-3.5 text-emerald-600 dark:text-emerald-400" />
                  {{ formatSpeed(dl.downloadSpeed) }}
                </span>
                <span class="inline-flex items-center gap-1.5 whitespace-nowrap text-zinc-500 dark:text-zinc-400">
                  <UIcon name="i-lucide-upload" class="size-3.5 text-sky-600 dark:text-sky-400" />
                  {{ formatSpeed(dl.uploadSpeed) }}
                </span>
                <span class="col-span-2 truncate text-zinc-500 dark:text-zinc-400">
                  {{ formatSize(dl.downloadedBytes) }} / {{ formatSize(dl.sizeBytes) }}
                </span>
              </div>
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

            <div class="flex flex-wrap items-center gap-1.5">
              <span v-if="dl.username" class="rounded-full bg-zinc-100 px-2 py-0.5 text-xs whitespace-nowrap text-zinc-600 dark:bg-white/10 dark:text-zinc-400">
                @{{ dl.username }}
              </span>
              <span class="rounded-full bg-amber-500/10 px-2 py-0.5 text-xs whitespace-nowrap text-amber-700 dark:text-amber-400">
                {{ savePathLabels[dl.savePath] || dl.savePath }}
              </span>
              <span
                v-if="dl.resolution || dl.indexerName"
                class="rounded-full bg-zinc-100 px-2 py-0.5 text-xs whitespace-nowrap text-zinc-600 dark:bg-white/10 dark:text-zinc-400"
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
      <div class="-mx-4 flex snap-x snap-mandatory scroll-px-6 gap-4 overflow-x-auto px-6 pb-4 pt-1 scrollbar-hide sm:-mx-6 sm:px-6">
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
      <MediaCarousel :title="t('dashboard.trendingNow')" :items="trendingItems" morph @item-click="goToItem" />
    </div>
    <div v-reveal="2" class="mb-8">
      <MediaCarousel :title="t('browse.popularMovies')" :items="popularMovies" morph @item-click="goToItem" />
    </div>
    <div v-reveal="3" class="mb-8">
      <MediaCarousel :title="t('browse.popularTv')" :items="popularTvShows" morph @item-click="goToItem" />
    </div>
    <div v-reveal class="mb-8">
      <MediaCarousel
        :title="t('browse.topRated')"
        :items="topRatedMovies"
        :loading="topRatedPending"
        morph
        @item-click="goToItem"
      />
    </div>
    <div v-for="g in homeGenres" :key="`${g.mediaType}-${g.id}`" v-reveal class="mb-8">
      <MediaCarousel
        :title="t(g.labelKey)"
        :items="genreItems[`${g.mediaType}-${g.id}`] ?? []"
        :loading="genrePending[`${g.mediaType}-${g.id}`]"
        morph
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
