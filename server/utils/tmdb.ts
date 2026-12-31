import { createError } from 'h3'
import { cacheGet, cacheSet, CACHE_TTL } from './cache'
import type {
  LibraryArtwork,
  TmdbMovie,
  TmdbTvShow,
  TmdbSeason,
  TmdbSearchResult,
  TmdbTrendingItem,
  TmdbImagesResponse,
  TmdbVideo
} from '#server/types/tmdb'

const DEFAULT_TMDB_BASE = 'https://api.themoviedb.org/3'
const TMDB_IMAGE_BASE = 'https://image.tmdb.org/t/p'

// Intentionally public, shared TMDB API v3 key - the built-in fallback used
// when the user has not set NUXT_TMDB_API_KEY.
export const BUILTIN_TMDB_API_KEY = '431a8708161bcd1f1fbe7536137e61ed'

// NUXT_TMDB_API_KEY (runtime config) takes precedence; the built-in shared
// key is the default, so TMDB always has a key to call with.
export function resolveTmdbApiKey(): string {
  const config = useRuntimeConfig()
  const key = ((config.tmdbApiKey as string) ?? '').trim()
  return key || BUILTIN_TMDB_API_KEY
}

// NUXT_TMDB_BASE_URL (runtime config) points Lode at a TMDB-compatible
// endpoint; the official API is the default. E2E tests use this to run
// against a local deterministic mock.
export function resolveTmdbBase(): string {
  const config = useRuntimeConfig()
  const base = ((config.tmdbBaseUrl as string) ?? '').trim()
  return base || DEFAULT_TMDB_BASE
}

const TMDB_BCP47_MAP: Record<string, string> = {
  pl: 'pl-PL',
  en: 'en-US',
  de: 'de-DE',
  fr: 'fr-FR',
  es: 'es-ES',
  pt: 'pt-BR'
}

export function resolveTmdbLanguage(locale: string): string {
  if (locale === 'original') return ''
  if (locale.includes('-')) {
    const shortCode = locale.split('-')[0] ?? locale
    return TMDB_BCP47_MAP[shortCode] ?? locale
  }
  return TMDB_BCP47_MAP[locale] ?? 'en-US'
}

function resolveTmdbLogoLanguage(locale: string): string {
  const code = resolveTmdbLanguage(locale).split('-')
  return code[0] ?? 'en'
}

function getApiKey(): string {
  return resolveTmdbApiKey()
}

function throwTmdbError(response: Response): never {
  if (response.status === 401) {
    throw createError({
      statusCode: 503,
      statusMessage: 'TMDB API key was rejected. Check NUXT_TMDB_API_KEY.'
    })
  }
  throw createError({
    statusCode: 502,
    statusMessage: `TMDB API error ${response.status}`
  })
}

export function getImageUrl(
  path: string | null,
  size: 'w92' | 'w154' | 'w185' | 'w300' | 'w342' | 'w500' | 'w780' | 'w1280' | 'original' = 'w342'
): string | null {
  if (path === null) return null
  return `${TMDB_IMAGE_BASE}/${size}${path}`
}

// Redis is optional; the in-memory layer keeps artwork lookups at zero cost
// after the first fetch even on installs without it.
const artworkMemory = new Map<string, { value: LibraryArtwork; expiresAt: number }>()
const ARTWORK_MEMORY_LIMIT = 5000

function artworkCacheKey(type: 'movie' | 'tv', tmdbId: number): string {
  return `tmdb:library-artwork:${type}:${tmdbId}`
}

export function hasLibraryArtwork(type: 'movie' | 'tv', tmdbId: number): boolean {
  const cached = artworkMemory.get(artworkCacheKey(type, tmdbId))
  return cached !== undefined && cached.expiresAt > Date.now()
}

// Direct image.tmdb.org URLs skip the media server entirely, so they work for
// Jellyfin, Plex or Emby alike. The path itself changes almost never, hence the
// long TTL; a failed lookup is left uncached and falls back to the server image.
export async function getLibraryArtwork(type: 'movie' | 'tv', tmdbId: number): Promise<LibraryArtwork> {
  const key = artworkCacheKey(type, tmdbId)
  const now = Date.now()
  const memory = artworkMemory.get(key)
  if (memory !== undefined && memory.expiresAt > now) return memory.value

  const cached = await cacheGet<LibraryArtwork>(key)
  if (cached !== null) {
    artworkMemory.set(key, { value: cached, expiresAt: now + CACHE_TTL.TMDB_LIBRARY_ARTWORK * 1000 })
    return cached
  }

  const url = new URL(`${resolveTmdbBase()}/${type}/${tmdbId}`)
  url.searchParams.set('api_key', getApiKey())
  const response = await fetch(url.toString(), { signal: AbortSignal.timeout(4000) })
  if (!response.ok) throw new Error(`TMDB artwork error ${response.status}`)

  const data = (await response.json()) as { poster_path?: string | null; backdrop_path?: string | null }
  const artwork: LibraryArtwork = {
    posterUrl: getImageUrl(data.poster_path ?? null, 'w500'),
    backdropUrl: getImageUrl(data.backdrop_path ?? null, 'w1280')
  }

  if (artworkMemory.size >= ARTWORK_MEMORY_LIMIT) artworkMemory.clear()
  artworkMemory.set(key, { value: artwork, expiresAt: now + CACHE_TTL.TMDB_LIBRARY_ARTWORK * 1000 })
  await cacheSet(key, artwork, CACHE_TTL.TMDB_LIBRARY_ARTWORK)
  return artwork
}

export async function searchMovies(query: string, page = 1, locale = 'en'): Promise<TmdbSearchResult<TmdbMovie>> {
  const lang = resolveTmdbLanguage(locale)
  const cacheKey = `tmdb:search:movie:${query}:${page}:${lang}`
  const cached = await cacheGet<TmdbSearchResult<TmdbMovie>>(cacheKey)
  if (cached !== null) return cached

  const url = new URL(`${resolveTmdbBase()}/search/movie`)
  url.searchParams.set('api_key', getApiKey())
  url.searchParams.set('language', lang)
  url.searchParams.set('query', query)
  url.searchParams.set('page', String(page))

  const response = await fetch(url.toString())
  if (!response.ok) throwTmdbError(response)

  const result = (await response.json()) as TmdbSearchResult<TmdbMovie>
  await cacheSet(cacheKey, result, CACHE_TTL.TMDB_POPULAR)
  return result
}

export async function getLogosForItems(
  items: Array<{ id: number; media_type: string }>,
  locale: string
): Promise<Map<number, string | null>> {
  const lang = resolveTmdbLanguage(locale)
  const logoLang = resolveTmdbLogoLanguage(locale)
  // Logo preference chain: the UI locale first, then English, then
  // language-less artwork. A Polish title without a Polish logo therefore
  // still gets its English logo instead of falling back to plain text.
  const logoLanguages: Array<string | null> = [...new Set([logoLang, ...(logoLang === 'en' ? [] : ['en']), null])]
  const logoMap = new Map<number, string | null>()
  const CONCURRENCY = 5
  const LOGO_TTL = 86400
  const NO_LOGO = '__none__'

  const uncached: Array<{ id: number; media_type: string }> = []

  for (const item of items) {
    const type = item.media_type === 'tv' ? 'tv' : 'movie'
    const cacheKey = `tmdb:logo:v2:${type}:${item.id}:${lang}`
    const cached = await cacheGet<string>(cacheKey)
    if (cached !== null) {
      logoMap.set(item.id, cached === NO_LOGO ? null : cached)
    } else {
      uncached.push(item)
    }
  }

  if (uncached.length === 0) return logoMap

  for (let i = 0; i < uncached.length; i += CONCURRENCY) {
    const batch = uncached.slice(i, i + CONCURRENCY)
    const results = await Promise.allSettled(
      batch.map(async (item) => {
        const type = item.media_type === 'tv' ? 'tv' : 'movie'
        const cacheKey = `tmdb:logo:v2:${type}:${item.id}:${lang}`

        const url = new URL(`${resolveTmdbBase()}/${type}/${item.id}/images`)
        url.searchParams.set('api_key', getApiKey())
        url.searchParams.set(
          'include_image_language',
          [...logoLanguages.filter((l): l is string => l !== null), 'null'].join(',')
        )

        const response = await fetch(url.toString())
        if (!response.ok) {
          await cacheSet(cacheKey, NO_LOGO, LOGO_TTL)
          return { id: item.id, logo: null as string | null }
        }

        const data = (await response.json()) as TmdbImagesResponse
        const logos = data.logos ?? []

        const picked =
          logoLanguages
            .map((preferred) => logos.find((l) => l.iso_639_1 === preferred))
            .find((match) => match !== undefined)?.file_path ?? null

        const logoUrl = picked !== null ? getImageUrl(picked, 'original') : null
        await cacheSet(cacheKey, logoUrl ?? NO_LOGO, LOGO_TTL)
        return { id: item.id, logo: logoUrl }
      })
    )

    for (const r of results) {
      if (r.status === 'fulfilled' && r.value !== undefined) {
        logoMap.set(r.value.id, r.value.logo)
      }
    }
  }

  return logoMap
}

export async function searchTvShows(query: string, page = 1, locale = 'en'): Promise<TmdbSearchResult<TmdbTvShow>> {
  const lang = resolveTmdbLanguage(locale)
  const cacheKey = `tmdb:search:tv:${query}:${page}:${lang}`
  const cached = await cacheGet<TmdbSearchResult<TmdbTvShow>>(cacheKey)
  if (cached !== null) return cached

  const url = new URL(`${resolveTmdbBase()}/search/tv`)
  url.searchParams.set('api_key', getApiKey())
  url.searchParams.set('language', lang)
  url.searchParams.set('query', query)
  url.searchParams.set('page', String(page))

  const response = await fetch(url.toString())
  if (!response.ok) throwTmdbError(response)

  const result = (await response.json()) as TmdbSearchResult<TmdbTvShow>
  await cacheSet(cacheKey, result, CACHE_TTL.TMDB_SEARCH)
  return result
}

export async function getMovieDetails(id: number, locale = 'en'): Promise<TmdbMovie> {
  const lang = resolveTmdbLanguage(locale)
  const cacheKey = `tmdb:movie:v2:${id}:${lang}`
  const cached = await cacheGet<TmdbMovie>(cacheKey)
  if (cached !== null) return cached

  const url = new URL(`${resolveTmdbBase()}/movie/${id}`)
  url.searchParams.set('api_key', getApiKey())
  if (lang) url.searchParams.set('language', lang)
  url.searchParams.set('append_to_response', 'external_ids,credits,videos')

  const response = await fetch(url.toString())
  if (!response.ok) throwTmdbError(response)

  const data = (await response.json()) as TmdbMovie & { external_ids?: { imdb_id: string | null } }
  if (pickTrailer(data.videos?.results) === null) {
    data.videos = await fetchEnglishVideos('movie', id)
  }
  const result: TmdbMovie = {
    ...data,
    imdb_id: data.external_ids?.imdb_id ?? null
  }

  await cacheSet(cacheKey, result, CACHE_TTL.TMDB_DETAILS)
  return result
}

export async function getTvShowDetails(id: number, locale = 'en'): Promise<TmdbTvShow> {
  const lang = resolveTmdbLanguage(locale)
  const cacheKey = `tmdb:tv:v2:${id}:${lang}`
  const cached = await cacheGet<TmdbTvShow>(cacheKey)
  if (cached !== null) return cached

  const url = new URL(`${resolveTmdbBase()}/tv/${id}`)
  url.searchParams.set('api_key', getApiKey())
  if (lang) url.searchParams.set('language', lang)
  url.searchParams.set('append_to_response', 'external_ids,credits,videos')

  const response = await fetch(url.toString())
  if (!response.ok) throwTmdbError(response)

  const data = (await response.json()) as TmdbTvShow
  if (pickTrailer(data.videos?.results) === null) {
    data.videos = await fetchEnglishVideos('tv', id)
  }
  await cacheSet(cacheKey, data, CACHE_TTL.TMDB_DETAILS)
  return data
}

// Videos are localized by the details request language; most titles have no
// trailer in e.g. Polish. Fall back to the English video list so the trailer
// button does not depend on the UI locale.
async function fetchEnglishVideos(
  mediaType: 'movie' | 'tv',
  id: number
): Promise<{ results: TmdbVideo[] }> {
  const cacheKey = `tmdb:videos:en-US:${mediaType}:${id}`
  const cached = await cacheGet<{ results: TmdbVideo[] }>(cacheKey)
  if (cached !== null) return cached

  const url = new URL(`${resolveTmdbBase()}/${mediaType}/${id}/videos`)
  url.searchParams.set('api_key', getApiKey())
  url.searchParams.set('language', 'en-US')

  let response: Response
  try {
    response = await fetch(url.toString())
  } catch {
    return { results: [] }
  }
  // `response` can be undefined when fetch is mocked (or a stub) with only
  // the first call resolved; treat that like any other failed fetch.
  if (response?.ok !== true) return { results: [] }

  const data = (await response.json()) as { results: TmdbVideo[] }
  await cacheSet(cacheKey, data, CACHE_TTL.TMDB_DETAILS)
  return data
}

// TMDB videos are almost always YouTube. Prefer an official YouTube trailer,
// then any YouTube trailer, then an official teaser, then any trailer on a
// supported site (Vimeo). Returns null when nothing playable exists.
export function pickTrailer(videos: TmdbVideo[] | undefined): TmdbVideo | null {
  if (videos === undefined || videos.length === 0) return null
  const supported = videos.filter((v) => v.site === 'YouTube' || v.site === 'Vimeo')
  return (
    supported.find((v) => v.site === 'YouTube' && v.type === 'Trailer' && v.official) ??
    supported.find((v) => v.site === 'YouTube' && v.type === 'Trailer') ??
    supported.find((v) => v.type === 'Trailer' && v.official) ??
    supported.find((v) => v.type === 'Trailer') ??
    supported.find((v) => v.site === 'YouTube' && v.type === 'Teaser' && v.official) ??
    null
  )
}

export function trailerEmbedUrl(video: TmdbVideo): string | null {
  if (video.site === 'YouTube') return `https://www.youtube-nocookie.com/embed/${video.key}?autoplay=1&rel=0`
  if (video.site === 'Vimeo') return `https://player.vimeo.com/video/${video.key}?autoplay=1`
  return null
}

export async function getRecommendations(
  mediaType: 'movie' | 'tv',
  id: number,
  locale = 'en'
): Promise<TmdbSearchResult<TmdbMovie | TmdbTvShow>> {
  const lang = resolveTmdbLanguage(locale)
  const cacheKey = `tmdb:recommendations:${mediaType}:${id}:${lang}`
  const cached = await cacheGet<TmdbSearchResult<TmdbMovie | TmdbTvShow>>(cacheKey)
  if (cached !== null) return cached

  const url = new URL(`${resolveTmdbBase()}/${mediaType}/${id}/recommendations`)
  url.searchParams.set('api_key', getApiKey())
  if (lang) url.searchParams.set('language', lang)
  url.searchParams.set('page', '1')

  const response = await fetch(url.toString())
  if (!response.ok) throwTmdbError(response)

  const result = (await response.json()) as TmdbSearchResult<TmdbMovie | TmdbTvShow>
  await cacheSet(cacheKey, result, CACHE_TTL.TMDB_POPULAR)
  return result
}

export async function getSeasonDetails(showId: number, seasonNumber: number, locale = 'en'): Promise<TmdbSeason> {
  const lang = resolveTmdbLanguage(locale)
  const cacheKey = `tmdb:tv:${showId}:season:${seasonNumber}:${lang}`
  const cached = await cacheGet<TmdbSeason>(cacheKey)
  if (cached !== null) return cached

  const url = new URL(`${resolveTmdbBase()}/tv/${showId}/season/${seasonNumber}`)
  url.searchParams.set('api_key', getApiKey())
  if (lang) url.searchParams.set('language', lang)

  const response = await fetch(url.toString())
  if (!response.ok) throwTmdbError(response)

  const data = (await response.json()) as TmdbSeason
  await cacheSet(cacheKey, data, CACHE_TTL.TMDB_DETAILS)
  return data
}

export async function getPopularMovies(locale = 'en', page = 1): Promise<TmdbSearchResult<TmdbMovie>> {
  const lang = resolveTmdbLanguage(locale)
  const cacheKey = `tmdb:popular:movie:${lang}:${page}`
  const cached = await cacheGet<TmdbSearchResult<TmdbMovie>>(cacheKey)
  if (cached !== null) return cached

  const url = new URL(`${resolveTmdbBase()}/movie/popular`)
  url.searchParams.set('api_key', getApiKey())
  url.searchParams.set('language', lang)
  url.searchParams.set('page', String(page))

  const response = await fetch(url.toString())
  if (!response.ok) throwTmdbError(response)

  const result = (await response.json()) as TmdbSearchResult<TmdbMovie>
  await cacheSet(cacheKey, result, CACHE_TTL.TMDB_POPULAR)
  return result
}

export async function getPopularTvShows(locale = 'en', page = 1): Promise<TmdbSearchResult<TmdbTvShow>> {
  const lang = resolveTmdbLanguage(locale)
  const cacheKey = `tmdb:popular:tv:${lang}:${page}`
  const cached = await cacheGet<TmdbSearchResult<TmdbTvShow>>(cacheKey)
  if (cached !== null) return cached

  const url = new URL(`${resolveTmdbBase()}/tv/popular`)
  url.searchParams.set('api_key', getApiKey())
  url.searchParams.set('language', lang)
  url.searchParams.set('page', String(page))

  const response = await fetch(url.toString())
  if (!response.ok) throwTmdbError(response)

  const result = (await response.json()) as TmdbSearchResult<TmdbTvShow>
  await cacheSet(cacheKey, result, CACHE_TTL.TMDB_POPULAR)
  return result
}

export async function getTrending(locale = 'en'): Promise<TmdbTrendingItem[]> {
  const lang = resolveTmdbLanguage(locale)
  const cacheKey = `tmdb:trending:all:week:${locale}`
  const cached = await cacheGet<TmdbTrendingItem[]>(cacheKey)
  if (cached !== null) return cached

  const url = new URL(`${resolveTmdbBase()}/trending/all/week`)
  url.searchParams.set('api_key', getApiKey())
  url.searchParams.set('language', lang)

  const response = await fetch(url.toString())
  if (!response.ok) throwTmdbError(response)

  const data = (await response.json()) as { results: TmdbTrendingItem[] }
  await cacheSet(cacheKey, data.results, CACHE_TTL.TMDB_POPULAR)
  return data.results
}

export async function getTopRatedMovies(locale = 'en', page = 1): Promise<TmdbSearchResult<TmdbMovie>> {
  const lang = resolveTmdbLanguage(locale)
  const cacheKey = `tmdb:top_rated:movie:${lang}:${page}`
  const cached = await cacheGet<TmdbSearchResult<TmdbMovie>>(cacheKey)
  if (cached !== null) return cached

  const url = new URL(`${resolveTmdbBase()}/movie/top_rated`)
  url.searchParams.set('api_key', getApiKey())
  url.searchParams.set('language', lang)
  url.searchParams.set('page', String(page))

  const response = await fetch(url.toString())
  if (!response.ok) throwTmdbError(response)

  const result = (await response.json()) as TmdbSearchResult<TmdbMovie>
  await cacheSet(cacheKey, result, CACHE_TTL.TMDB_POPULAR)
  return result
}

export async function getMoviesByGenre(genreId: number, locale = 'en', page = 1): Promise<TmdbSearchResult<TmdbMovie>> {
  const lang = resolveTmdbLanguage(locale)
  const cacheKey = `tmdb:genre:movie:${genreId}:${lang}:${page}`
  const cached = await cacheGet<TmdbSearchResult<TmdbMovie>>(cacheKey)
  if (cached !== null) return cached

  const url = new URL(`${resolveTmdbBase()}/discover/movie`)
  url.searchParams.set('api_key', getApiKey())
  url.searchParams.set('language', lang)
  url.searchParams.set('with_genres', String(genreId))
  url.searchParams.set('sort_by', 'vote_count.desc')
  url.searchParams.set('vote_count.gte', '100')
  url.searchParams.set('page', String(page))

  const response = await fetch(url.toString())
  if (!response.ok) throwTmdbError(response)

  const result = (await response.json()) as TmdbSearchResult<TmdbMovie>
  await cacheSet(cacheKey, result, CACHE_TTL.TMDB_GENRE)
  return result
}

export async function getTvByGenre(genreId: number, locale = 'en', page = 1): Promise<TmdbSearchResult<TmdbTvShow>> {
  const lang = resolveTmdbLanguage(locale)
  const cacheKey = `tmdb:genre:tv:${genreId}:${lang}:${page}`
  const cached = await cacheGet<TmdbSearchResult<TmdbTvShow>>(cacheKey)
  if (cached !== null) return cached

  const url = new URL(`${resolveTmdbBase()}/discover/tv`)
  url.searchParams.set('api_key', getApiKey())
  url.searchParams.set('language', lang)
  url.searchParams.set('with_genres', String(genreId))
  url.searchParams.set('sort_by', 'vote_count.desc')
  url.searchParams.set('vote_count.gte', '100')
  url.searchParams.set('page', String(page))

  const response = await fetch(url.toString())
  if (!response.ok) throwTmdbError(response)

  const result = (await response.json()) as TmdbSearchResult<TmdbTvShow>
  await cacheSet(cacheKey, result, CACHE_TTL.TMDB_GENRE)
  return result
}
