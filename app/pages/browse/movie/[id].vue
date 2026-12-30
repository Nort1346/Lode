<template>
  <div v-if="pending" class="space-y-8">
    <div class="flex flex-col gap-8 lg:flex-row">
      <USkeleton class="mx-auto h-72 w-48 rounded-xl lg:mx-0 lg:h-96 lg:w-64" />
      <div class="flex-1 space-y-4">
        <USkeleton class="h-8 w-2/3 rounded" />
        <USkeleton class="h-5 w-1/3 rounded" />
        <div class="flex gap-3">
          <USkeleton class="h-4 w-12 rounded" />
          <USkeleton class="h-4 w-16 rounded" />
          <USkeleton class="h-4 w-8 rounded" />
        </div>
        <div class="flex gap-2">
          <USkeleton class="h-6 w-16 rounded-full" />
          <USkeleton class="h-6 w-20 rounded-full" />
          <USkeleton class="h-6 w-14 rounded-full" />
        </div>
        <div class="space-y-2">
          <USkeleton class="h-4 w-full rounded" />
          <USkeleton class="h-4 w-full rounded" />
          <USkeleton class="h-4 w-3/4 rounded" />
        </div>
        <USkeleton class="h-4 w-40 rounded" />
        <USkeleton class="h-9 w-36 rounded-lg" />
      </div>
    </div>
    <div class="space-y-2">
      <USkeleton class="h-10 w-48 rounded-xl" />
      <USkeleton class="h-20 w-full rounded-xl" />
      <USkeleton class="h-20 w-full rounded-xl" />
      <USkeleton class="h-20 w-full rounded-xl" />
    </div>
  </div>

  <div v-else-if="error || !movie" class="rounded-xl bg-red-500/10 p-6 text-center text-red-500 dark:text-red-400">
    {{ t('movie.loadError') }}
  </div>

  <div v-else>
    <div
      v-if="movie.backdropUrl"
      class="fixed top-0 left-0 z-0 h-[70vh] w-full bg-cover bg-center"
      :style="{
        backgroundImage: `url(${movie.backdropUrl})`,
        maskImage: 'linear-gradient(to bottom, black 60%, transparent 100%)',
        WebkitMaskImage: 'linear-gradient(to bottom, black 60%, transparent 100%)'
      }"
    >
      <div
        class="h-full w-full bg-linear-to-b from-white/90 via-white/70 to-default dark:from-black/95 dark:via-black/70"
      />
    </div>

    <div v-reveal="'fade'" class="relative z-10 flex flex-col gap-8 lg:flex-row">
      <div class="shrink-0">
        <img
          v-if="movie.posterUrl"
          :src="movie.posterUrl"
          :alt="movie.title"
          class="mx-auto w-48 rounded-xl shadow-2xl lg:mx-0 lg:w-64"
        />
      </div>

      <div class="flex-1">
        <div class="flex flex-wrap items-center gap-3">
          <h1 class="text-3xl font-bold break-words text-zinc-900 dark:text-white lg:text-4xl">{{ movie.title }}</h1>
          <InLibraryBadge v-if="movie.inLibrary" />
        </div>
        <p v-if="movie.originalTitle !== movie.title" class="mt-1 text-lg text-zinc-500 dark:text-zinc-400">
          {{ movie.originalTitle }}
        </p>

        <div class="mt-4 flex flex-wrap items-center gap-3">
          <span v-if="movie.releaseDate" class="text-zinc-600 dark:text-zinc-300">{{
            movie.releaseDate.slice(0, 4)
          }}</span>
          <span v-if="movie.runtime" class="text-zinc-600 dark:text-zinc-300"
            >{{ movie.runtime }} {{ t('common.min') }}</span
          >
          <span v-if="movie.rating > 0" class="flex items-center gap-1 text-amber-500">
            <UIcon name="i-lucide-star" class="size-4" />
            {{ movie.rating.toFixed(1) }}
          </span>
          <UDropdownMenu :items="languageDropdownItems">
            <UButton
              variant="ghost"
              size="sm"
              icon="i-lucide-languages"
              :label="getCurrentLanguageLabel(movie?.originalLanguage)"
              trailing-icon="i-lucide-chevron-down"
              class="text-zinc-500 dark:text-zinc-400 hover:text-amber-500 dark:hover:text-amber-400"
            />
          </UDropdownMenu>
        </div>

        <div class="mt-3 flex flex-wrap gap-2">
          <span
            v-for="genre in movie.genres"
            :key="genre.id"
            class="rounded-full bg-zinc-200/50 px-3 py-1 text-xs font-medium text-zinc-700 dark:bg-zinc-700/50 dark:text-zinc-300"
          >
            {{ genre.name }}
          </span>
        </div>

        <p class="mt-6 leading-relaxed text-zinc-700 dark:text-zinc-300">{{ movie.overview }}</p>

        <a
          v-if="movie.imdbId"
          :href="`https://www.imdb.com/title/${movie.imdbId}/`"
          target="_blank"
          rel="noopener noreferrer"
          class="mt-4 inline-flex items-center gap-1 text-sm text-zinc-600 dark:text-zinc-400 hover:text-amber-500 transition-colors"
        >
          <UIcon name="i-lucide-external-link" class="size-3.5" />
          IMDB: {{ movie.imdbId }}
        </a>

        <div class="mt-4 flex flex-wrap items-center gap-3">
          <WatchButton :tmdb-id="movie.id" :in-library="movie.inLibrary" />
          <UButton
            v-if="requestStatus === null"
            color="primary"
            variant="soft"
            icon="i-lucide-message-square-plus"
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
            @click="toggleWishlist"
          >
            {{ wishlisted ? t('wishlist.alreadyInWishlist') : t('wishlist.addToWishlist') }}
          </UButton>
        </div>
      </div>
    </div>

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
                downloadActive ||
                (torrent.magnetLink === null && torrent.guid === null && torrent.downloadUrl === null) ||
                isPrivateLimitExceeded(torrent)
              "
              @click="downloadTorrent(torrent, idx)"
            >
              {{ isPrivateLimitExceeded(torrent) ? t('movie.limitReached') : t('movie.download') }}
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
              downloadActive || (torrent.magnetLink === null && torrent.guid === null && torrent.downloadUrl === null)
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
import type { Torrent } from '~/types/media'
import type { MovieData } from '~/types/browse'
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
const { t } = useI18n()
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

const { mediaLanguage, getLanguageOptions, getCurrentLanguageLabel } = useMediaLanguage()

const languageDropdownItems = computed(() =>
  getLanguageOptions(movie.value?.originalLanguage).map((opt) => ({
    label: opt.label,
    icon: opt.icon,
    onSelect() {
      mediaLanguage.value = opt.value
    }
  }))
)

// route.params.id is typed string | string[] | undefined, but on this dynamic route it is always a plain string
const mediaId = computed(() => (typeof route.params.id === 'string' ? route.params.id : ''))

const { data, pending, error } = await useFetch<{ movie: MovieData }>(
  computed(() => `/api/browse/movie/${mediaId.value}?locale=${mediaLanguage.value}`),
  { watch: [mediaLanguage] }
)

const movie = computed(() => data.value?.movie ?? null)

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
  () => `/api/browse/movie/${mediaId.value}/torrents-stream?locale=${mediaLanguage.value}`
)
watch(
  torrentStreamUrl,
  (url) => {
    startTorrentSearch(url)
  },
  { immediate: true }
)

const { data: limits } = useFetch('/api/user/limits')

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
