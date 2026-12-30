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
        <USkeleton class="h-9 w-36 rounded-lg" />
      </div>
    </div>
    <div class="space-y-4">
      <div class="flex items-center gap-4">
        <USkeleton class="h-6 w-20 rounded" />
        <USkeleton class="h-9 w-48 rounded-lg" />
      </div>
      <USkeleton class="h-24 w-full rounded-xl" />
      <USkeleton class="h-32 w-full rounded-xl" />
      <USkeleton class="h-32 w-full rounded-xl" />
    </div>
  </div>

  <div v-else-if="error || !show" class="rounded-xl bg-red-500/10 p-6 text-center text-red-500 dark:text-red-400">
    {{ t('tv.loadError') }}
  </div>

  <div v-else>
    <div
      v-if="show.backdropUrl"
      class="fixed top-0 left-0 z-0 h-[70vh] w-full bg-cover bg-center"
      :style="{
        backgroundImage: `url(${show.backdropUrl})`,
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
          v-if="show.posterUrl"
          :src="show.posterUrl"
          :alt="show.name"
          class="mx-auto w-48 rounded-xl shadow-2xl lg:mx-0 lg:w-64"
        />
      </div>

      <div class="flex-1">
        <div class="flex flex-wrap items-center gap-3">
          <h1 class="text-3xl font-bold break-words text-zinc-900 dark:text-white lg:text-4xl">{{ show.name }}</h1>
          <InLibraryBadge v-if="show.inLibrary" />
        </div>
        <p v-if="show.originalName !== show.name" class="mt-1 text-lg text-zinc-500 dark:text-zinc-400">
          {{ show.originalName }}
        </p>

        <div class="mt-4 flex flex-wrap items-center gap-3">
          <span v-if="show.firstAirDate" class="text-zinc-600 dark:text-zinc-300">{{
            show.firstAirDate.slice(0, 4)
          }}</span>
          <span class="text-zinc-600 dark:text-zinc-300">
            {{ show.numberOfSeasons }} {{ show.numberOfSeasons === 1 ? t('tv.season_one') : t('tv.season_many') }}
          </span>
          <span v-if="show.rating > 0" class="flex items-center gap-1 text-amber-500">
            <UIcon name="i-lucide-star" class="size-4" />
            {{ show.rating.toFixed(1) }}
          </span>
          <UDropdownMenu :items="languageDropdownItems">
            <UButton
              variant="ghost"
              size="sm"
              icon="i-lucide-languages"
              :label="getCurrentLanguageLabel(show?.originalLanguage)"
              trailing-icon="i-lucide-chevron-down"
              class="text-zinc-500 dark:text-zinc-400 hover:text-amber-500 dark:hover:text-amber-400"
            />
          </UDropdownMenu>
        </div>

        <div class="mt-3 flex flex-wrap gap-2">
          <span
            v-for="genre in show.genres"
            :key="genre.id"
            class="rounded-full bg-zinc-200/50 px-3 py-1 text-xs font-medium text-zinc-700 dark:bg-zinc-700/50 dark:text-zinc-300"
          >
            {{ genre.name }}
          </span>
        </div>

        <p class="mt-6 leading-relaxed text-zinc-700 dark:text-zinc-300">{{ show.overview }}</p>

        <a
          v-if="show.imdbId"
          :href="`https://www.imdb.com/title/${show.imdbId}/`"
          target="_blank"
          rel="noopener noreferrer"
          class="mt-4 inline-flex items-center gap-1 text-sm text-zinc-600 dark:text-zinc-400 hover:text-amber-500 transition-colors"
        >
          <UIcon name="i-lucide-external-link" class="size-3.5" />
          IMDB: {{ show.imdbId }}
        </a>

        <div class="mt-4 flex flex-wrap items-center gap-3">
          <WatchButton :tmdb-id="show.id" :in-library="show.inLibrary" />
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

      <div class="mb-6 flex flex-wrap items-center gap-x-3 gap-y-2">
        <h2 class="flex items-center text-xl font-bold text-zinc-900 dark:text-white">
          <UIcon name="i-lucide-download" class="mr-2 size-5" />
          {{ t('tv.seasons') }}
        </h2>
        <USelect
          v-model="selectedSeason"
          :items="seasonOptions"
          size="md"
          class="w-48 cursor-pointer"
          :ui="{
            base: 'border border-zinc-200/70 bg-white/60 text-sm shadow-sm ring-0 backdrop-blur-md hover:bg-white/80 dark:border-zinc-700/60 dark:bg-zinc-800/60 dark:hover:bg-zinc-800/80'
          }"
        />
        <BrowseTorrentFilters
          v-if="!searching && seasonLimitInfo === null && seasonItems.length > 0"
          v-model="filterState"
          :items="seasonItems"
          part="trigger"
          class="ml-auto"
        />
      </div>

      <BrowseTorrentFilters
        v-if="!searching && seasonLimitInfo === null && seasonItems.length > 0"
        v-model="filterState"
        :items="seasonItems"
        part="status"
      />

      <BrowseSearchProgress
        v-if="searching"
        :phase="searchPhase"
        :label="show?.name ?? ''"
        :queries-total="queriesTotal"
        :queries-completed="queriesCompleted"
        :current-query="currentQuery"
        :found="foundSoFar"
        :skipped-queries="skippedQueries"
      />

      <div
        v-else-if="seasonLimitInfo"
        class="rounded-xl border border-amber-500/50 bg-amber-500/10 p-8 text-center dark:bg-amber-500/5"
      >
        <UIcon name="i-lucide-alert-triangle" class="mx-auto mb-3 size-10 text-amber-500" />
        <h3 class="mb-2 text-lg font-bold text-amber-600 dark:text-amber-400">
          {{ t('browse.limitReached') }}
        </h3>
        <div class="mb-2 flex items-center justify-center gap-4 text-sm text-zinc-700 dark:text-zinc-300">
          <span>{{
            t('browse.limitActive', { active: seasonLimitInfo.activeCount, limit: seasonLimitInfo.limit })
          }}</span>
          <span class="text-zinc-400 dark:text-zinc-500">·</span>
          <span>{{ t('browse.limitToday', { today: seasonLimitInfo.todayCount, limit: seasonLimitInfo.limit }) }}</span>
        </div>
        <p class="text-xs text-zinc-500 dark:text-zinc-400">{{ t('browse.limitResetInfo') }}</p>
      </div>

      <div v-else-if="seasonPayload">
        <div v-if="visiblePacks.length > 0" class="mb-6">
          <h3 class="mb-3 text-sm font-semibold text-zinc-500 dark:text-zinc-400">{{ t('tv.seasonPacks') }}</h3>
          <TransitionGroup appear name="filter-list" tag="div" class="relative flex flex-col gap-4 torrent-list">
            <BrowseSeasonPackCard
              v-for="(pack, idx) in visiblePacks"
              :key="torrentKey(pack)"
              :style="`--i: ${idx}`"
              :pack="pack"
              :selected-season="selectedSeason"
              :loading="downloadingPackIdx === idx"
              :disabled="
                downloadActive ||
                (pack.magnetLink === null && pack.guid === null && pack.downloadUrl === null) ||
                isPrivateLimitExceeded(pack.isPrivate)
              "
              :limit-exceeded="isPrivateLimitExceeded(pack.isPrivate)"
              :is-dev="isDev"
              :debug-open="debugOpenKey === `pack-${idx}`"
              @download="
                downloadTorrent(
                  pack.magnetLink,
                  seasonPackLabel(pack),
                  String(idx),
                  'pack',
                  pack.guid,
                  pack.indexer,
                  pack.downloadUrl,
                  pack.size,
                  pack.resolution
                )
              "
              @toggle-debug="toggleDebug(`pack-${idx}`)"
            />
          </TransitionGroup>
        </div>

        <div v-if="visibleEpisodePacks.length > 0" class="mb-6">
          <h3 class="mb-3 text-sm font-semibold text-zinc-500 dark:text-zinc-400">{{ t('tv.episodePacks') }}</h3>
          <TransitionGroup appear name="filter-list" tag="div" class="relative flex flex-col gap-4 torrent-list">
            <BrowseEpisodePackCard
              v-for="(pack, idx) in visibleEpisodePacks"
              :key="torrentKey(pack)"
              :style="`--i: ${idx}`"
              :pack="pack"
              :loading="downloadingEpisodePackIdx === idx"
              :disabled="
                downloadActive ||
                (pack.magnetLink === null && pack.guid === null && pack.downloadUrl === null) ||
                isPrivateLimitExceeded(pack.isPrivate)
              "
              :limit-exceeded="isPrivateLimitExceeded(pack.isPrivate)"
              @download="
                downloadTorrent(
                  pack.magnetLink,
                  episodePackLabel(pack),
                  `episode-pack-${idx}`,
                  'pack',
                  pack.guid,
                  pack.indexer,
                  pack.downloadUrl,
                  pack.size,
                  pack.resolution
                )
              "
            />
          </TransitionGroup>
        </div>

        <TransitionGroup
          v-if="visibleEpisodes.length > 0"
          appear
          name="filter-list"
          tag="div"
          class="relative flex flex-col gap-4 torrent-list"
        >
          <BrowseEpisodeCard
            v-for="(ep, epIdx) in visibleEpisodes"
            :key="ep.id"
            :style="`--i: ${epIdx}`"
            :episode="ep"
            :show-name="show?.name ?? ''"
            :selected-season="selectedSeason"
            :downloading-key="downloadingKey"
            :is-dev="isDev"
            :debug-key="debugOpenKey"
            :is-private-limit-exceeded="isPrivateLimitExceeded"
            @download-torrent="
              (payload) =>
                downloadTorrent(
                  payload.magnetLink,
                  payload.label,
                  payload.key,
                  payload.type,
                  payload.guid,
                  payload.indexer,
                  payload.downloadUrl,
                  payload.size,
                  payload.resolution
                )
            "
            @toggle-debug="(key) => toggleDebug(key)"
          />
        </TransitionGroup>

        <div
          v-else
          class="rounded-xl bg-zinc-100/50 py-8 text-center text-zinc-500 dark:bg-zinc-800/50 dark:text-zinc-400"
        >
          <p>{{ t('browse.torrentFilters.noMatches') }}</p>
          <p class="mt-1 text-xs">{{ t('browse.torrentFilters.hiddenCount', { count: hiddenCount }) }}</p>
        </div>

        <div v-if="visibleOther.length > 0" class="mt-6">
          <h3 class="mb-1 text-sm font-semibold text-zinc-500 dark:text-zinc-400">
            {{ t('tv.otherReleases') }}
          </h3>
          <p class="mb-3 text-xs text-zinc-400 dark:text-zinc-500">{{ t('tv.otherReleasesHint') }}</p>
          <TransitionGroup appear name="filter-list" tag="div" class="relative flex flex-col gap-1 torrent-list">
            <BrowseTorrentRow
              v-for="(torrent, otherIdx) in visibleOther"
              :key="torrentKey(torrent)"
              :style="`--i: ${otherIdx}`"
              :torrent="torrent"
              :loading="downloadingKey === `other-${otherIdx}`"
              :disabled="
                downloadActive || (torrent.magnetLink === null && torrent.guid === null && torrent.downloadUrl === null)
              "
              :limit-exceeded="isPrivateLimitExceeded(torrent.isPrivate)"
              :is-dev="isDev"
              :debug-open="debugOpenKey === `other-${otherIdx}`"
              @download="downloadOtherTorrent(torrent, otherIdx)"
              @toggle-debug="toggleDebug(`other-${otherIdx}`)"
            />
          </TransitionGroup>
        </div>
      </div>
    </div>

    <UModal v-model:open="requestModalOpen">
      <template #header>
        <h3 class="text-xl font-semibold text-zinc-900 dark:text-white">{{ show?.name }}</h3>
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
import type { ShowData, SeasonData } from '~/types/browse'
import type { EpisodeTorrent } from '~/types/media'
import type { RequestStatus } from '~/types/requests'
import type { AddTorrentResponse } from '~/types/downloads'
import { emptyFilters, hasActiveFilters, matchesFilters, torrentKey } from '#shared/torrent-filters'
import { episodePackLabelKey, episodePackLabelParts, seasonPackDownloadLabel } from '~/utils/season-label'
import type { TorrentFilterItem, TorrentFiltersState } from '#shared/torrent-filters'

const route = useRoute()
const selectedSeason = ref(1)

// The component is reused when navigating show -> show: a show with fewer seasons must
// not keep requesting the previous show's selected season
// Filters are display-only: they hide items from the already ranked payload
// but never reorder it or affect downloads. They persist across season
// switches (in-page navigation) and reset only when the show changes -
// same pattern as selectedSeason above
const filterState = ref<TorrentFiltersState>(emptyFilters())
watch(
  () => route.params.id,
  () => {
    selectedSeason.value = 1
    filterState.value = emptyFilters()
  }
)
const downloadingKey = ref<string | null>(null)
const downloadingPackIdx = ref<number | null>(null)
const downloadingEpisodePackIdx = ref<number | null>(null)
const { active: downloadActive, startDownload, finishDownload } = useDownloadOverlay()
const requesting = ref(false)
const requestStatus = ref<RequestStatus>(null)
const rejectedAdminNote = ref<string | null>(null)
const wishlisted = ref(false)

const debugOpenKey = ref<string | null>(null)
const requestModalOpen = ref(false)
useScrollLock(() => requestModalOpen.value)
const requestNote = ref('')
const { t } = useI18n()
const toast = useToast()
const { user } = useUserSession()
const { tmdbBlocked } = useServiceHealth()
const { guard: guardDownload } = useDownloadGuard()

const isDev = computed(() => import.meta.dev && user.value?.role === 'admin')

function toggleDebug(key: string) {
  debugOpenKey.value = debugOpenKey.value === key ? null : key
}

const { mediaLanguage, getLanguageOptions, getCurrentLanguageLabel } = useMediaLanguage()

const languageDropdownItems = computed(() =>
  getLanguageOptions(show.value?.originalLanguage).map((opt) => ({
    label: opt.label,
    icon: opt.icon,
    onSelect() {
      mediaLanguage.value = opt.value
    }
  }))
)

// route.params.id is typed string | string[] | undefined, but on this dynamic route it is always a plain string
const mediaId = computed(() => (typeof route.params.id === 'string' ? route.params.id : ''))

const {
  data: showData,
  pending,
  error
} = await useFetch<{ show: ShowData }>(
  computed(() => `/api/browse/tv/${mediaId.value}?locale=${mediaLanguage.value}`),
  { watch: [mediaLanguage] }
)

const show = computed(() => showData.value?.show ?? null)

// Plain app title while the show is loading (and on load failure); the actual
// show name once it has arrived
useSeoMeta({
  title: () => (show.value ? `${show.value.name} | ${t('seo.title')}` : t('seo.title'))
})

const { data: limits } = useFetch('/api/user/limits')

const seasonOptions = computed(() => {
  if (show.value === null) return []
  return show.value.seasons.map((s) => ({
    label: `${s.name} (${s.episodeCount} ${t('tv.episodes')})`,
    value: s.seasonNumber
  }))
})

const {
  phase: searchPhase,
  queriesTotal,
  queriesCompleted,
  foundSoFar,
  currentQuery,
  skippedQueries,
  payload: seasonPayload,
  limitInfo: seasonLimitInfo,
  start: startSeasonSearch
} = useTorrentSearch<SeasonData>()

const searching = computed(
  () => searchPhase.value === 'connecting' || searchPhase.value === 'searching' || searchPhase.value === 'finishing'
)

const seasonStreamUrl = computed(
  () => `/api/browse/tv/${mediaId.value}/season/${selectedSeason.value}/torrents-stream?locale=${mediaLanguage.value}`
)
watch(
  seasonStreamUrl,
  (url) => {
    startSeasonSearch(url)
  },
  { immediate: true }
)

// Everything in the loaded season payload (season packs + every episode's
// torrents) is one flat filterable list
const seasonItems = computed<TorrentFilterItem[]>(() => {
  const payload = seasonPayload.value
  if (payload === null) return []
  return [
    ...payload.seasonPacks,
    ...(payload.episodePacks ?? []),
    ...payload.episodes.flatMap((ep) => ep.torrents),
    ...payload.otherTorrents
  ]
})

const visiblePacks = computed(() => {
  const payload = seasonPayload.value
  if (payload === null) return []
  return payload.seasonPacks.filter((pack) => matchesFilters(pack, filterState.value))
})

// Hybrid visibility: with no filters active, episodes without any found
// torrents stay visible in a dimmed "no sources" state (the card already
// renders tv.noTorrents for them); once the user filters, only matching
// episodes show. Their (zero) torrents still count as hidden either way
const visibleEpisodes = computed(() => {
  const payload = seasonPayload.value
  if (payload === null) return []
  const strict = hasActiveFilters(filterState.value)
  return payload.episodes
    .map((ep) => ({ ...ep, torrents: ep.torrents.filter((torrent) => matchesFilters(torrent, filterState.value)) }))
    .filter((ep) => ep.torrents.length > 0 || !strict)
})

const visibleEpisodePacks = computed(() => {
  const payload = seasonPayload.value
  if (payload === null) return []
  return (payload.episodePacks ?? []).filter((pack) => matchesFilters(pack, filterState.value))
})

const visibleOther = computed(() => {
  const payload = seasonPayload.value
  if (payload === null) return []
  return (payload.otherTorrents ?? []).filter((torrent) => matchesFilters(torrent, filterState.value))
})

const visibleCount = computed(
  () =>
    visiblePacks.value.length +
    visibleEpisodePacks.value.length +
    visibleEpisodes.value.reduce((sum, ep) => sum + ep.torrents.length, 0) +
    visibleOther.value.length
)
const hiddenCount = computed(() => seasonItems.value.length - visibleCount.value)

function seasonPackLabel(pack: { seasons: number[] }): string {
  return seasonPackDownloadLabel(show.value?.name ?? '', pack.seasons ?? [], selectedSeason.value)
}

function episodePackLabel(pack: { seasons: number[]; episodes: number[] }): string {
  const parts = episodePackLabelParts(pack.seasons ?? [], pack.episodes ?? [], selectedSeason.value)
  return `${show.value?.name ?? ''} ${t(episodePackLabelKey(parts), parts)}`
}

function isPrivateLimitExceeded(isPrivate: boolean): boolean {
  if (!isPrivate) return false
  if (!limits.value) return false
  return limits.value.todayPrivate >= limits.value.privateLimit
}

async function downloadTorrent(
  magnetLink: string | null,
  label: string,
  key: string,
  type?: string,
  guid?: string | null,
  indexer?: string,
  downloadUrl?: string | null,
  torrentSize?: number,
  resolution?: string | null
) {
  const hasMagnet = magnetLink !== null && magnetLink.length > 0
  const hasGuid = guid !== null && guid !== undefined && guid.length > 0
  const hasDownloadUrl = downloadUrl !== null && downloadUrl !== undefined && downloadUrl.length > 0
  if (!hasMagnet && !hasGuid && !hasDownloadUrl) return
  if (!(await guardDownload())) return

  if (type === 'pack') {
    if (key.startsWith('episode-pack-')) {
      downloadingEpisodePackIdx.value = Number(key.slice('episode-pack-'.length))
    } else {
      downloadingPackIdx.value = Number(key)
    }
  } else {
    downloadingKey.value = key
  }
  startDownload(label || t('download.adding'))

  try {
    const res = await $fetch<AddTorrentResponse>('/api/browse/download', {
      method: 'POST',
      body: {
        magnetLink: magnetLink ?? '',
        downloadUrl: downloadUrl ?? '',
        guid: guid ?? '',
        indexer: indexer ?? '',
        resolution: resolution ?? null,
        label,
        savePath: 'series',
        tmdbId: show.value?.id ?? null,
        mediaType: 'tv',
        torrentSize: torrentSize ?? 0
      }
    })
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
    toast.add({ title: t('download.added'), description: t('download.addedDesc', { label }), color: 'success' })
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
        description: t('download.alreadyExistsDesc', { label }),
        color: 'info'
      })
    } else {
      toast.add({ title: t('download.error'), description: describeApiError(e, t).description, color: 'error' })
    }
  } finally {
    downloadingKey.value = null
    downloadingPackIdx.value = null
    downloadingEpisodePackIdx.value = null
    finishDownload()
  }
}

function downloadOtherTorrent(torrent: EpisodeTorrent, idx: number) {
  void downloadTorrent(
    torrent.magnetLink,
    `${show.value?.name ?? ''} ${torrent.title}`,
    `other-${idx}`,
    undefined,
    torrent.guid,
    torrent.indexer,
    torrent.downloadUrl,
    torrent.size,
    torrent.resolution
  )
}

// When navigating show -> show the component is reused: a slow response for the previous
// show must not overwrite the new show's request status
let requestStatusSeq = 0

async function loadRequestStatus(showId: number, seq: number) {
  try {
    const res = await $fetch<{ status: string | null; adminNote: string | null }>(
      `/api/requests/mine?mediaType=tv&mediaId=${showId}`
    )
    if (seq !== requestStatusSeq) return
    requestStatus.value = res.status as 'pending' | 'accepted' | 'rejected' | null
    rejectedAdminNote.value = res.adminNote
  } catch {
    // not logged in or error
  }
}

watchEffect(() => {
  const showData = show.value
  if (!showData) return
  void loadRequestStatus(showData.id, ++requestStatusSeq)
})

function openRequestModal() {
  requestNote.value = ''
  requestModalOpen.value = true
}

async function submitRequest() {
  if (!show.value) return
  requesting.value = true
  try {
    await $fetch('/api/requests/post', {
      method: 'POST',
      body: {
        mediaType: 'tv',
        mediaId: show.value.id,
        mediaTitle: show.value.name,
        mediaPoster: show.value.posterUrl,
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

async function loadWishlistState(showId: number, seq: number) {
  try {
    const res = await $fetch<{ wishlisted: boolean }>(`/api/wishlist/check?mediaType=tv&mediaId=${showId}`)
    if (seq !== wishlistSeq) return
    wishlisted.value = res.wishlisted
  } catch {
    // not logged in or error
  }
}

watchEffect(() => {
  const showData = show.value
  if (!showData) return
  void loadWishlistState(showData.id, ++wishlistSeq)
})

async function toggleWishlist() {
  const showData = show.value
  if (!showData) return
  try {
    if (wishlisted.value) {
      await $fetch('/api/wishlist', { method: 'DELETE', body: { mediaType: 'tv', mediaId: showData.id } })
      wishlisted.value = false
      toast.add({ title: t('wishlist.removedFromWishlist'), color: 'success' })
    } else {
      await $fetch('/api/wishlist', {
        method: 'POST',
        body: {
          mediaType: 'tv',
          mediaId: showData.id,
          mediaTitle: showData.name,
          mediaPoster: showData.posterUrl
        }
      })
      wishlisted.value = true
      toast.add({
        title: t('wishlist.addedToWishlist'),
        description: t('wishlist.addedToWishlistDesc', { title: showData.name }),
        color: 'success'
      })
    }
  } catch (e: unknown) {
    toast.add({ title: t('wishlist.failed'), description: describeApiError(e, t).description, color: 'error' })
  }
}
</script>
