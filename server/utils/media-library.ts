import type { MediaServerItemDto } from '#server/types/media-library'
import type { LibraryArtwork } from '#server/types/tmdb'
import type { LibraryItem, LibraryStats } from '#shared/library'
import { emptyLibraryStats } from '#shared/library'
import { getLibraryArtwork, hasLibraryArtwork } from '#server/utils/tmdb'

// Bound the work on a cold cache: cached items are skipped, so a large library
// is enriched over the next few loads instead of blocking the first one.
const ARTWORK_LOOKUP_LIMIT = 120
const ARTWORK_CONCURRENCY = 12
const ARTWORK_FAILURE_LIMIT = 8

// Tick-based runtimes are converted to whole minutes for the UI.
const TICKS_PER_MINUTE = 600_000_000

function trimOrNull(value: string | undefined): string | null {
  const trimmed = value?.trim()
  return trimmed !== undefined && trimmed.length > 0 ? trimmed : null
}

function yearOf(item: MediaServerItemDto): number | null {
  if (item.ProductionYear !== undefined && Number.isInteger(item.ProductionYear) && item.ProductionYear > 0) {
    return item.ProductionYear
  }
  const match = /^(\d{4})/.exec(item.PremiereDate ?? '')
  if (match?.[1] === undefined) return null
  const year = Number(match[1])
  return Number.isInteger(year) ? year : null
}

function imageUrl(
  id: string,
  type: 'Primary' | 'Backdrop',
  tag: string | undefined,
  index = 0,
  width = type === 'Primary' ? 400 : 1280
): string | null {
  if (tag === undefined || tag.length === 0) return null
  const params = new URLSearchParams({ type, tag, width: String(width) })
  if (type === 'Backdrop') params.set('index', String(index))
  return `/api/library/image/${encodeURIComponent(id)}?${params.toString()}`
}

function countOf(value: number | undefined): number | null {
  if (value === undefined || !Number.isFinite(value)) return null
  const count = Math.trunc(value)
  return count > 0 ? count : null
}

function tmdbIdOf(item: MediaServerItemDto): number | null {
  const raw = item.ProviderIds?.Tmdb?.trim()
  if (raw === undefined || raw.length === 0) return null
  const id = Number(raw)
  return Number.isInteger(id) && id > 0 ? id : null
}

/**
 * Turns a media server item into the small, UI-ready shape the Library page uses.
 * Items that are not movies or series (folders, episodes, music) return null.
 */
export function mapMediaLibraryItem(raw: MediaServerItemDto): LibraryItem | null {
  const id = raw.Id?.trim()
  const title = raw.Name?.trim()
  const type = raw.Type === 'Movie' ? 'movie' : raw.Type === 'Series' ? 'series' : null
  if (id === undefined || id.length === 0 || title === undefined || title.length === 0 || type === null) {
    return null
  }

  const originalTitle = trimOrNull(raw.OriginalTitle)
  const runtimeTicks = raw.RunTimeTicks
  const runtimeMinutes =
    runtimeTicks !== undefined && Number.isFinite(runtimeTicks) && runtimeTicks > 0
      ? Math.max(1, Math.round(runtimeTicks / TICKS_PER_MINUTE))
      : null
  const genres = Array.from(
    new Set((raw.Genres ?? []).map((genre) => genre.trim()).filter((genre) => genre.length > 0))
  )

  return {
    id,
    type,
    tmdbId: tmdbIdOf(raw),
    title,
    originalTitle: originalTitle === title ? null : originalTitle,
    year: yearOf(raw),
    overview: raw.Overview?.trim() ?? '',
    rating: raw.CommunityRating !== undefined && Number.isFinite(raw.CommunityRating) ? raw.CommunityRating : null,
    officialRating: trimOrNull(raw.OfficialRating),
    runtimeMinutes,
    episodeCount: type === 'series' ? countOf(raw.RecursiveItemCount) : null,
    seasonCount: type === 'series' ? countOf(raw.ChildCount) : null,
    genres,
    posterUrl: imageUrl(id, 'Primary', raw.ImageTags?.Primary),
    backdropUrl: imageUrl(id, 'Backdrop', raw.BackdropImageTags?.[0]),
    addedAt: trimOrNull(raw.DateCreated)
  }
}

// Resolves TMDB artwork for items that have a TMDB id. Direct CDN URLs are
// browser-cached and provider independent; the media server image stays as the
// fallback for items without a TMDB id or with no TMDB artwork.
export async function enrichLibraryArtwork(items: LibraryItem[]): Promise<LibraryItem[]> {
  const candidates = items.filter(
    (item) => item.tmdbId !== null && !hasLibraryArtwork(item.type === 'movie' ? 'movie' : 'tv', item.tmdbId)
  )
  const window = candidates.slice(0, ARTWORK_LOOKUP_LIMIT)
  if (window.length === 0) return items

  const artwork = new Map<string, LibraryArtwork | null>()
  let failures = 0
  let next = 0

  async function worker() {
    while (next < window.length && failures < ARTWORK_FAILURE_LIMIT) {
      const item = window[next]
      next += 1
      if (item === undefined || item.tmdbId === null) continue

      const key = `${item.type}:${item.tmdbId}`
      try {
        artwork.set(key, await getLibraryArtwork(item.type === 'movie' ? 'movie' : 'tv', item.tmdbId))
      } catch {
        failures += 1
        artwork.set(key, null)
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(ARTWORK_CONCURRENCY, window.length) }, () => worker()))

  return items.map((item) => {
    if (item.tmdbId === null) return item
    const resolved = artwork.get(`${item.type}:${item.tmdbId}`)
    if (resolved === undefined || resolved === null) return item
    return {
      ...item,
      posterUrl: resolved.posterUrl ?? item.posterUrl,
      backdropUrl: resolved.backdropUrl ?? item.backdropUrl
    }
  })
}

export function summarizeLibrary(items: LibraryItem[]): LibraryStats {
  const stats = emptyLibraryStats()
  const genres = new Set<string>()

  for (const item of items) {
    if (item.type === 'movie') stats.movies += 1
    else {
      stats.series += 1
      stats.episodes += item.episodeCount ?? 0
    }
    for (const genre of item.genres) genres.add(genre)
  }

  stats.genres = genres.size
  return stats
}
