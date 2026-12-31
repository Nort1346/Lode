<template>
  <div v-if="pending" class="space-y-10">
    <USkeleton class="min-h-[480px] w-full rounded-2xl sm:min-h-[540px] lg:min-h-[600px]" />
  </div>

  <div v-else-if="error || !movie" class="rounded-xl bg-red-500/10 p-6 text-center text-red-500 dark:text-red-400">
    {{ t('movie.loadError') }}
  </div>

  <div v-else>
    <MediaDetailHero
      :id="movie.id"
      type="movie"
      :title="movie.title"
      :original-title="movie.originalTitle"
      :overview="movie.overview"
      :poster-url="movie.posterUrl"
      :backdrop-url="movie.backdropUrl"
      :tagline="movie.tagline"
      :status="movie.status"
      :rating="movie.rating"
      :vote-count="movie.voteCount"
      :in-library="movie.inLibrary"
      :imdb-id="movie.imdbId"
      :trailer-url="movie.trailerUrl"
      :meta="heroMeta"
      :facts="heroFacts"
      :genres="movie.genres"
    >
      <template #primary-actions>
        <WatchButton :tmdb-id="movie.id" :in-library="movie.inLibrary" />
      </template>
      <template #secondary-actions>
        <UButton
          v-if="requestStatus === null && !movie.inLibrary"
          color="primary"
          variant="soft"
          icon="i-lucide-message-square-plus"
          size="lg"
          class="font-semibold"
          :loading="requesting"
          @click="openRequestModal"
        >
          {{ t('requests.requestThis') }}
        </UButton>
        <span v-else-if="requestStatus === 'pending'" class="inline-flex items-center gap-2 text-sm text-amber-500">
          <UIcon name="i-lucide-clock" class="size-4" />
          {{ t('requests.pending') }}
        </span>
        <span v-else-if="requestStatus === 'accepted'" class="inline-flex items-center gap-2 text-sm text-green-500">
          <UIcon name="i-lucide-check-circle" class="size-4" />
          {{ t('requests.accepted') }}
        </span>
        <span v-else-if="requestStatus === 'rejected'" class="inline-flex items-center gap-2 text-sm text-red-500">
          <UIcon name="i-lucide-x-circle" class="size-4" />
          {{ t('requests.rejected') }}
        </span>
        <p
          v-if="requestStatus === 'rejected' && rejectedAdminNote"
          class="w-full text-xs text-zinc-500 dark:text-zinc-400 italic"
        >
          {{ t('requests.adminResponse') }}: {{ rejectedAdminNote }}
        </p>
        <UButton
          color="error"
          variant="soft"
          :icon="wishlisted ? 'i-lucide-heart-off' : 'i-lucide-heart'"
          size="lg"
          class="font-semibold"
          @click="toggleWishlist"
        >
          {{ wishlisted ? t('wishlist.alreadyInWishlist') : t('wishlist.addToWishlist') }}
        </UButton>
      </template>
    </MediaDetailHero>

    <div class="relative z-10 mt-10">
      <ServiceHealthBanner />


      <div class="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        <h2 class="flex items-center text-xl font-bold text-zinc-900 dark:text-white">
          <UIcon name="i-lucide-download" class="mr-2 size-5" />
          {{ t('movie.availableTorrents') }}
        </h2>
        <BrowseTorrentFilters
          v-if="!searching && limitInfo === null && torrents.length > 0"
          v-model="filterState"
          :items="torrents"
          part="trigger"
          class="ml-auto"
        />
      </div>

      <p class="mb-4 mt-3 flex items-start gap-2 text-sm text-zinc-500 dark:text-zinc-400">
        <UIcon name="i-lucide-lightbulb" class="mt-0.5 size-4 shrink-0 text-amber-500" />
        {{ t('detail.startHintMovie') }}
      </p>

      <BrowseTorrentFilters
        v-if="!searching && limitInfo === null && torrents.length > 0"
        v-model="filterState"
        :items="torrents"
        part="status"
      />

      <BrowseSearchProgress
        v-if="searching"
        :phase="searchPhase"
        :label="movie?.title ?? ''"
        :queries-total="queriesTotal"
        :queries-completed="queriesCompleted"
        :current-query="currentQuery"
        :found="foundSoFar"
        :skipped-queries="skippedQueries"
      />

      <div
        v-else-if="limitInfo"
        class="rounded-xl border border-amber-500/50 bg-amber-500/10 p-8 text-center dark:bg-amber-500/5"
      >
        <UIcon name="i-lucide-alert-triangle" class="mx-auto mb-3 size-10 text-amber-500" />
        <h3 class="mb-2 text-lg font-bold text-amber-600 dark:text-amber-400">
          {{ t('browse.limitReached') }}
        </h3>
        <div class="mb-2 flex items-center justify-center gap-4 text-sm text-zinc-700 dark:text-zinc-300">
          <span>{{ t('browse.limitActive', { active: limitInfo.activeCount, limit: limitInfo.limit }) }}</span>
          <span class="text-zinc-400 dark:text-zinc-500">·</span>
          <span>{{ t('browse.limitToday', { today: limitInfo.todayCount, limit: limitInfo.limit }) }}</span>
        </div>
        <p class="text-xs text-zinc-500 dark:text-zinc-400">{{ t('browse.limitResetInfo') }}</p>
      </div>

      <div
        v-else-if="torrents.length === 0"
        class="rounded-xl bg-zinc-100/50 py-8 text-center text-zinc-500 dark:bg-zinc-800/50 dark:text-zinc-400"
      >
        <p>{{ t('movie.noTorrents') }}</p>
      </div>

      <div
        v-else-if="visibleTorrents.length === 0"
        class="rounded-xl bg-zinc-100/50 py-8 text-center text-zinc-500 dark:bg-zinc-800/50 dark:text-zinc-400"
      >
        <p>{{ t('browse.torrentFilters.noMatches') }}</p>
        <p class="mt-1 text-xs">{{ t('browse.torrentFilters.hiddenCount', { count: hiddenTorrents }) }}</p>
      </div>

      <TransitionGroup v-else appear name="filter-list" tag="div" class="relative space-y-2 torrent-list">
        <div
          v-for="(torrent, idx) in visibleTorrents"
          :key="torrentKey(torrent)"
          :style="`--i: ${idx}`"
          class="flex flex-col gap-3 rounded-xl border p-4 transition-all sm:flex-row sm:items-center sm:justify-between"
          :class="
            torrent.recommended
              ? 'border-amber-400 bg-white/50 shadow-md shadow-amber-500/10 dark:border-amber-500/50 dark:bg-amber-500/5'
              : 'border-zinc-200 bg-white/50 dark:border-zinc-700 dark:bg-zinc-800/50'
          "
        >
          <div class="flex-1 min-w-0">
            <div class="flex flex-wrap items-center gap-1">
              <span
                v-if="torrent.recommended"
                class="inline-flex items-center gap-1 rounded bg-amber-500/20 px-1.5 py-0.5 text-xs font-bold whitespace-nowrap text-amber-600 dark:text-amber-400"
              >
                <UIcon name="i-lucide-star" class="size-3" />
                {{ t('movie.recommended') }}
              </span>
              <BrowseReleaseTags
                :tags="torrent.tags"
                :resolution="torrent.resolution"
                :language-label="torrent.language ? formatLanguage(torrent.language) : null"
              />
            </div>
            <BrowseTorrentTitle class="mt-1" :text="torrent.title" />
            <div class="mt-1 flex items-center gap-3 text-xs text-zinc-500 dark:text-zinc-400">
              <span>{{ torrent.sizeFormatted }}</span>
              <span class="flex items-center gap-1 text-emerald-500">
                <UIcon name="i-lucide-arrow-up" class="size-3" />
                {{ torrent.seeders }}
              </span>
              <span class="flex items-center gap-1 text-red-500">
                <UIcon name="i-lucide-arrow-down" class="size-3" />
                {{ torrent.leechers }}
              </span>
              <span>{{ torrent.indexer }}</span>
            </div>
          </div>

          <div class="flex items-center gap-3">
            <div class="text-right">
              <div
                class="text-lg font-bold"
                :class="
                  torrent.percentage >= 80
                    ? 'text-emerald-500'
                    : torrent.percentage >= 60
                      ? 'text-amber-500'
                      : 'text-zinc-500'
                "
              >
                {{ torrent.percentage }}%
              </div>
            </div>
            <UButton
              :color="isPrivateLimitExceeded(torrent) ? 'error' : 'warning'"
              icon="i-lucide-download"
              :loading="downloadingIdx === idx"
              :disabled="
                downloadsBlocked ||
                downloadActive ||
                (torrent.magnetLink === null && torrent.guid === null && torrent.downloadUrl === null) ||
                isPrivateLimitExceeded(torrent)
              "
              @click="downloadTorrent(torrent, idx)"
            >
              {{ downloadsBlocked ? t('detail.inLibrary') : isPrivateLimitExceeded(torrent) ? t('movie.limitReached') : t('movie.download') }}
            </UButton>
            <UButton
              v-if="isDev"
              size="xs"
              color="neutral"
              variant="ghost"
              icon="i-lucide-bug"
              @click="toggleDebug(idx)"
            />
          </div>
          <div
            v-if="isDev && debugOpenIdx === idx"
            class="mt-2 rounded-lg border border-zinc-200 bg-zinc-50 p-3 font-mono text-xs dark:border-zinc-700 dark:bg-zinc-900"
          >
            <div class="mb-2 flex items-center gap-2 font-bold text-zinc-500 dark:text-zinc-400">
              <UIcon name="i-lucide-bug" class="size-3" />
              Dev Info
            </div>
            <div class="space-y-1.5">
              <div class="flex items-center gap-2">
                <span class="w-24 text-zinc-400">indexer:</span>
                <span class="text-zinc-700 dark:text-zinc-300">{{ torrent.indexer }}</span>
              </div>
              <div class="flex items-center gap-2">
                <span class="w-24 text-zinc-400">magnetLink:</span>
                <span
                  class="max-w-xs truncate"
                  :class="torrent.magnetLink ? 'text-emerald-600 dark:text-emerald-400' : 'text-zinc-400'"
                >
                  {{ torrent.magnetLink ?? '-' }}
                </span>
                <UButton
                  v-if="torrent.magnetLink"
                  size="xs"
                  color="neutral"
                  variant="ghost"
                  icon="i-lucide-copy"
                  @click="copyToClipboard(torrent.magnetLink!)"
                />
              </div>
              <div class="flex items-center gap-2">
                <span class="w-24 text-zinc-400">downloadUrl:</span>
                <span
                  class="max-w-xs truncate"
                  :class="torrent.downloadUrl ? 'text-emerald-600 dark:text-emerald-400' : 'text-zinc-400'"
                >
                  {{ torrent.downloadUrl ?? '-' }}
                </span>
                <UButton
                  v-if="torrent.downloadUrl"
                  size="xs"
                  color="neutral"
                  variant="ghost"
                  icon="i-lucide-copy"
                  @click="copyToClipboard(torrent.downloadUrl!)"
                />
              </div>
              <div class="flex items-center gap-2">
                <span class="w-24 text-zinc-400">guid:</span>
                <span
                  class="max-w-xs truncate"
                  :class="torrent.guid ? 'text-emerald-600 dark:text-emerald-400' : 'text-zinc-400'"
                >
                  {{ torrent.guid ?? '-' }}
                </span>
                <UButton
                  v-if="torrent.guid"
                  size="xs"
                  color="neutral"
                  variant="ghost"
                  icon="i-lucide-copy"
                  @click="copyToClipboard(torrent.guid!)"
                />
              </div>
            </div>
          </div>
        </div>
      </TransitionGroup>

      <details v-if="otherTorrents.length > 0" class="group mt-6">
        <summary
          class="flex cursor-pointer items-center gap-2 rounded-lg border border-zinc-200 bg-white/50 px-4 py-3 text-sm font-semibold text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800/50 dark:text-zinc-300"
        >
          <UIcon name="i-lucide-chevron-right" class="size-4 transition-transform group-open:rotate-90" />
          {{ t('movie.otherResults') }} ({{ otherTorrents.length }})
        </summary>
        <p class="mt-2 text-xs text-zinc-500 dark:text-zinc-400">{{ t('movie.otherResultsHint') }}</p>
        <TransitionGroup appear name="filter-list" tag="div" class="relative mt-3 flex flex-col gap-1 torrent-list">
          <BrowseTorrentRow
            v-for="(torrent, otherIdx) in visibleOtherTorrents"
            :key="torrentKey(torrent)"
            :style="`--i: ${otherIdx}`"
            :torrent="torrent"
            :loading="downloadingOtherIdx === otherIdx"
            :disabled="
              downloadsBlocked ||
              downloadActive ||
              (torrent.magnetLink === null && torrent.guid === null && torrent.downloadUrl === null)
            "
            :limit-exceeded="isPrivateLimitExceeded(torrent)"
            :is-dev="isDev"
            :debug-open="debugOpenOtherIdx === otherIdx"
            @download="downloadOtherTorrent(torrent, otherIdx)"
            @toggle-debug="toggleDebugOther(otherIdx)"
          />
        </TransitionGroup>
      </details>
    </div>

    <MediaCastRail :cast="movie.cast" />

    <div v-if="recommendations.length > 0" class="relative z-10 mt-10">
      <MediaCarousel
        :title="t('detail.recommendations')"
        :items="recommendations"
        :loading="recommendationsPending"
        @item-click="goToItem"
      />
    </div>

    <UModal v-model:open="requestModalOpen">
      <template #header>
        <h3 class="text-xl font-semibold text-zinc-900 dark:text-white">{{ movie?.title }}</h3>
      </template>
      <template #body>
        <UFormField :label="t('requests.messageToAdmin')">
          <UInput
            v-model="requestNote"
            :placeholder="t('requests.messagePlaceholder')"
            :maxlength="255"
            class="w-full"
            @keydown.enter.prevent
          />
          <p class="mt-1 text-xs text-zinc-400 dark:text-zinc-500 text-right">{{ requestNote.length }}/255</p>
        </UFormField>
      </template>
      <template #footer>
        <div class="flex justify-end gap-2">
          <UButton :label="t('common.cancel')" variant="soft" @click="void (requestModalOpen = false)" />
          <UButton :label="t('requests.requestThis')" :loading="requesting" @click="submitRequest" />
        </div>
      </template>
    </UModal>

    <!-- Blocking dialog while the metadata service is unavailable -->
    <ServiceHealthModal v-if="tmdbBlocked" service="tmdb" />
  </div>
</template>

<script setup lang="ts">
import type { MovieData } from '~/types/browse'
import type { HeroMeta } from '~/types/detail'
import type { MediaCarouselItem, Torrent } from '~/types/media'
import type { RequestStatus } from '~/types/requests'
import type { AddTorrentResponse } from '~/types/downloads'
import { useCopyToClipboard } from '~/composables/useClipboard'
import { emptyFilters, matchesFilters, torrentKey } from '#shared/torrent-filters'
import type { TorrentFiltersState } from '#shared/torrent-filters'

const route = useRoute()
const downloadingIdx = ref<number | null>(null)
const { active: downloadActive, startDownload, finishDownload } = useDownloadOverlay()
const { tmdbBlocked } = useServiceHealth()
const { guard: guardDownload } = useDownloadGuard()
const requesting = ref(false)
const requestStatus = ref<RequestStatus>(null)
const rejectedAdminNote = ref<string | null>(null)
const wishlisted = ref(false)

const debugOpenIdx = ref<number | null>(null)
const downloadingOtherIdx = ref<number | null>(null)
const debugOpenOtherIdx = ref<number | null>(null)
const requestModalOpen = ref(false)
useScrollLock(() => requestModalOpen.value)
const requestNote = ref('')
const { t, locale } = useI18n()
const toast = useToast()
const { user } = useUserSession()

const isDev = computed(() => import.meta.dev && user.value?.role === 'admin')

function toggleDebug(idx: number) {
  debugOpenIdx.value = debugOpenIdx.value === idx ? null : idx
}

function toggleDebugOther(idx: number) {
  debugOpenOtherIdx.value = debugOpenOtherIdx.value === idx ? null : idx
}

const { copyToClipboard } = useCopyToClipboard()
const { goToItem } = useGoToItem()


// route.params.id is typed string | string[] | undefined, but on this dynamic route it is always a plain string
const mediaId = computed(() => (typeof route.params.id === 'string' ? route.params.id : ''))

const { data, pending, error } = await useFetch<{ movie: MovieData }>(
  computed(() => `/api/browse/movie/${mediaId.value}?locale=${locale.value}`),
  { watch: [locale] }
)

const movie = computed(() => data.value?.movie ?? null)

const heroMeta = computed<HeroMeta[]>(() => {
  if (movie.value === null) return []
  const items: HeroMeta[] = []
  if (movie.value.releaseDate) items.push({ text: movie.value.releaseDate.slice(0, 4) })
  if (movie.value.runtime !== null && movie.value.runtime > 0) {
    items.push({ text: `${movie.value.runtime} ${t('common.min')}` })
  }
  if (movie.value.rating > 0) items.push({ icon: 'i-lucide-star', text: movie.value.rating.toFixed(1), tone: 'rating' })
  return items
})

const heroFacts = computed<HeroMeta[]>(() => {
  if (movie.value === null) return []
  return []
})

const { data: recommendationsData, pending: recommendationsPending } = useFetch<{
  items: MediaCarouselItem[]
}>(
  computed(() =>
    `/api/browse/recommendations?type=movie&id=${mediaId.value}&locale=${locale.value}`
  ),
  { watch: [locale, mediaId] }
)
const recommendations = computed(() => recommendationsData.value?.items ?? [])


// Plain app title while the movie is loading (and on load failure); the actual
// movie name once it has arrived
useSeoMeta({
  title: () => (movie.value ? `${movie.value.title} | ${t('seo.title')}` : t('seo.title'))
})

const {
  phase: searchPhase,
  queriesTotal,
  queriesCompleted,
  foundSoFar,
  currentQuery,
  skippedQueries,
  payload: torrentPayload,
  limitInfo,
  start: startTorrentSearch
} = useTorrentSearch<{ torrents: Torrent[]; otherTorrents: Torrent[] }>()

const torrents = computed(() => torrentPayload.value?.torrents ?? [])
const otherTorrents = computed(() => torrentPayload.value?.otherTorrents ?? [])
const searching = computed(
  () => searchPhase.value === 'connecting' || searchPhase.value === 'searching' || searchPhase.value === 'finishing'
)

// Client-side display filter over the loaded (already ranked) list: it only
// hides items, never reorders them. Per media - navigating to another movie
// starts with no filters (same reset pattern as the TV page's selectedSeason)
const filterState = ref<TorrentFiltersState>(emptyFilters())
watch(
  () => route.params.id,
  () => {
    filterState.value = emptyFilters()
  }
)
const visibleTorrents = computed(() => torrents.value.filter((torrent) => matchesFilters(torrent, filterState.value)))
const visibleOtherTorrents = computed(() =>
  otherTorrents.value.filter((torrent) => matchesFilters(torrent, filterState.value))
)
const hiddenTorrents = computed(() => torrents.value.length - visibleTorrents.value.length)

const torrentStreamUrl = computed(
  () => `/api/browse/movie/${mediaId.value}/torrents-stream?locale=${locale.value}`
)
watch(
  torrentStreamUrl,
  (url) => {
    startTorrentSearch(url)
  },
  { immediate: true }
)

const { data: limits } = useFetch('/api/user/limits')

const { data: libraryDownloads } = useFetch<{ blockInLibrary: boolean }>('/api/library-downloads')

// Downloads stay available for in-library titles by default (a previous user
// may have fetched the wrong version); the admin opt-in blocks re-downloads.
const downloadsBlocked = computed(() => libraryDownloads.value?.blockInLibrary === true && movie.value?.inLibrary === true)

function isPrivateLimitExceeded(torrent: Torrent): boolean {
  if (!torrent.isPrivate) return false
  if (!limits.value) return false
  return limits.value.todayPrivate >= limits.value.privateLimit
}

function formatLanguage(lang: string): string {
  const map: Record<string, string> = {
    'pl-dub': t('browse.plDubbing'),
    'pl-sub': t('browse.plSubtitles'),
    'pl-lektor': t('browse.plLektor'),
    en: 'English'
  }
  return map[lang] ?? lang
}

function statusLabelFor(status: string): string | null {
  const labels: Record<string, string> = {
    Released: t('detail.statusReleased'),
    'Post Production': t('detail.statusPostProduction'),
    'In Production': t('detail.statusInProduction'),
    Planned: t('detail.statusPlanned'),
    Canceled: t('detail.statusCanceled')
  }
  return labels[status] ?? null
}

// When navigating movie -> movie the component is reused: a slow response for the previous
// movie must not overwrite the new movie's request status
let requestStatusSeq = 0

async function loadRequestStatus(movieId: number, seq: number) {
  try {
    const res = await $fetch<{ status: string | null; adminNote: string | null }>(
      `/api/requests/mine?mediaType=movie&mediaId=${movieId}`
    )
    if (seq !== requestStatusSeq) return
    requestStatus.value = res.status as 'pending' | 'accepted' | 'rejected' | null
    rejectedAdminNote.value = res.adminNote
  } catch {
    // not logged in or error
  }
}

watchEffect(() => {
  const movieData = movie.value
  if (movieData === null) return
  void loadRequestStatus(movieData.id, ++requestStatusSeq)
})

function openRequestModal() {
  requestNote.value = ''
  requestModalOpen.value = true
}

async function submitRequest() {
  if (!movie.value) return
  requesting.value = true
  try {
    await $fetch('/api/requests/post', {
      method: 'POST',
      body: {
        mediaType: 'movie',
        mediaId: movie.value.id,
        mediaTitle: movie.value.title,
        mediaPoster: movie.value.posterUrl,
        userNote: requestNote.value || null
      }
    })
    requestStatus.value = 'pending'
    requestModalOpen.value = false
    toast.add({
      title: t('requests.requestSuccess'),
      description: t('requests.requestSuccessDesc'),
      color: 'success'
    })
  } catch (e: unknown) {
    const friendly = describeApiError(e, t)
    if (getApiStatusCode(e) === 409) {
      toast.add({ title: t('requests.alreadyRequested'), description: friendly.description, color: 'warning' })
    } else {
      toast.add({ title: friendly.title, description: friendly.description, color: 'error' })
    }
  } finally {
    requesting.value = false
  }
}

let wishlistSeq = 0

async function loadWishlistState(movieId: number, seq: number) {
  try {
    const res = await $fetch<{ wishlisted: boolean }>(`/api/wishlist/check?mediaType=movie&mediaId=${movieId}`)
    if (seq !== wishlistSeq) return
    wishlisted.value = res.wishlisted
  } catch {
    // not logged in or error
  }
}

watchEffect(() => {
  const movieData = movie.value
  if (!movieData) return
  void loadWishlistState(movieData.id, ++wishlistSeq)
})

async function toggleWishlist() {
  const movieData = movie.value
  if (!movieData) return
  try {
    if (wishlisted.value) {
      await $fetch('/api/wishlist', { method: 'DELETE', body: { mediaType: 'movie', mediaId: movieData.id } })
      wishlisted.value = false
      toast.add({ title: t('wishlist.removedFromWishlist'), color: 'success' })
    } else {
      await $fetch('/api/wishlist', {
        method: 'POST',
        body: {
          mediaType: 'movie',
          mediaId: movieData.id,
          mediaTitle: movieData.title,
          mediaPoster: movieData.posterUrl
        }
      })
      wishlisted.value = true
      toast.add({
        title: t('wishlist.addedToWishlist'),
        description: t('wishlist.addedToWishlistDesc', { title: movieData.title }),
        color: 'success'
      })
    }
  } catch (e: unknown) {
    toast.add({ title: t('wishlist.failed'), description: describeApiError(e, t).description, color: 'error' })
  }
}

async function downloadTorrent(torrent: Torrent, idx: number, group: 'main' | 'other' = 'main') {
  if (downloadsBlocked.value) return
  const hasMagnet = torrent.magnetLink !== null && torrent.magnetLink.length > 0
  const hasGuid = torrent.guid !== null && torrent.guid.length > 0
  const hasDownloadUrl = torrent.downloadUrl !== null && torrent.downloadUrl.length > 0
  if (!hasMagnet && !hasGuid && !hasDownloadUrl) return
  if (!(await guardDownload())) return
  const loadingRef = group === 'other' ? downloadingOtherIdx : downloadingIdx
  loadingRef.value = idx
  startDownload(movie.value?.title ?? t('download.adding'))

  try {
    const res = await $fetch<AddTorrentResponse>('/api/browse/download', {
      method: 'POST',
      body: {
        magnetLink: torrent.magnetLink ?? '',
        downloadUrl: torrent.downloadUrl ?? '',
        guid: torrent.guid ?? '',
        indexer: torrent.indexer,
        resolution: torrent.resolution ?? null,
        label: movie.value?.title ?? t('download.film'),
        savePath: 'movies',
        tmdbId: movie.value?.id ?? null,
        mediaType: 'movie',
        torrentSize: torrent.size ?? 0
      }
    })
    const label = movie.value?.title ?? t('download.film')
    if (res.already === true) {
      toast.add({ title: t('download.already'), description: t('download.alreadyDesc', { label }), color: 'info' })
      await navigateTo('/dashboard/downloads')
      return
    }
    if (res.alreadyComplete === true) {
      toast.add({
        title: t('download.alreadyComplete'),
        description: t('download.alreadyCompleteDesc', { label }),
        color: 'info'
      })
      return
    }
    if (res.alreadyDownloading === true) {
      toast.add({
        title: t('download.alreadyDownloading'),
        description: t('download.alreadyDownloadingDesc', { label }),
        color: 'info'
      })
      return
    }
    toast.add({
      title: t('download.added'),
      description: t('download.addedDesc', { label: movie.value?.title ?? t('download.film') }),
      color: 'success'
    })
    await navigateTo('/dashboard/downloads')
  } catch (e: unknown) {
    const status = getApiStatusCode(e)
    if (status === 507) {
      toast.add({
        title: t('download.diskFull'),
        description: e instanceof Error ? e.message : undefined,
        color: 'warning'
      })
    } else if (status === 413) {
      toast.add({
        title: t('download.sizeLimit'),
        description: e instanceof Error ? e.message : undefined,
        color: 'warning'
      })
    } else if (status === 409) {
      toast.add({
        title: t('download.alreadyExists'),
        description: t('download.alreadyExistsDesc', { label: movie.value?.title ?? t('download.film') }),
        color: 'info'
      })
    } else {
      toast.add({ title: t('download.error'), description: describeApiError(e, t).description, color: 'error' })
    }
  } finally {
    loadingRef.value = null
    finishDownload()
  }
}

function downloadOtherTorrent(torrent: Torrent, idx: number) {
  void downloadTorrent(torrent, idx, 'other')
}
</script>
