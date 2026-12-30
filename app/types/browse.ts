import type { Genre } from './media'

export type SearchPhase = 'idle' | 'debouncing' | 'loading' | 'success' | 'empty' | 'error'

// Geometry of the segmented type control's sliding thumb, measured from the
// active button's offset metrics (offsetParent = the control container)
export interface TypeThumbRect {
  left: number
  top: number
  width: number
  height: number
}

// A tier query that did not complete: 'timeout' hit the per-request deadline
// (a slow indexer behind Prowlarr), 'error' failed for another reason
export interface SlowQueryInfo {
  text: string
  reason: 'timeout' | 'error'
}

export interface SearchResultItem {
  id: number
  type: 'movie' | 'tv'
  title: string
  overview: string
  posterUrl: string | null
  backdropUrl: string | null
  year: string
  rating: number
  genres: string[]
  inLibrary: boolean
}

export interface BrowseSearchSource {
  q: () => string
  type: () => string
  genres: () => number[]
  locale: () => string
  fetchResults: (signal: AbortSignal) => Promise<SearchResultItem[]>
}

export interface CastMember {
  id: number
  name: string
  character: string
  profileUrl: string | null
}

export interface MovieData {
  id: number
  title: string
  originalTitle: string
  originalLanguage: string
  overview: string
  posterUrl: string | null
  backdropUrl: string | null
  releaseDate: string
  rating: number
  voteCount: number
  runtime: number | null
  genres: Genre[]
  imdbId: string | null
  inLibrary: boolean
  tagline: string
  status: string
  trailerUrl: string | null
  cast: CastMember[]
}

export interface ShowData {
  id: number
  name: string
  originalName: string
  originalLanguage: string
  overview: string
  posterUrl: string | null
  backdropUrl: string | null
  imdbId: string | null
  firstAirDate: string
  rating: number
  voteCount: number
  genres: Genre[]
  numberOfSeasons: number
  numberOfEpisodes: number
  inLibrary: boolean
  tagline: string
  status: string
  lastAirDate: string | null
  networks: string[]
  trailerUrl: string | null
  cast: CastMember[]
  seasons: Array<{
    id: number
    seasonNumber: number
    name: string
    posterUrl: string | null
    episodeCount: number
  }>
}

export interface Episode {
  id: number
  episodeNumber: number
  name: string
  overview: string
  stillUrl: string | null
  airDate: string
  rating: number
  runtime: number | null
  torrents: import('./media').EpisodeTorrent[]
}

export interface SeasonData {
  season: { seasonNumber: number; name: string; posterUrl: string | null }
  episodes: Episode[]
  seasonPacks: import('./media').SeasonPack[]
  episodePacks: import('./media').EpisodePack[]
  otherTorrents: import('./media').EpisodeTorrent[]
}
