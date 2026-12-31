// Poster/backdrop URLs resolved for a library item. Kept provider-agnostic so
// Jellyfin, Plex or Emby items can all use the same TMDB artwork path.
export interface LibraryArtwork {
  posterUrl: string | null
  backdropUrl: string | null
}

export interface TmdbAlternativeTitle {
  title: string
  iso_639_1: string | null
  type?: number
}

export interface TmdbAlternativeName {
  name: string
  iso_639_1: string | null
  type?: number
}

export interface TmdbVideo {
  key: string
  site: string
  type: string
  official: boolean
  name: string
}

export interface TmdbCastMember {
  id: number
  name: string
  character: string
  profile_path: string | null
  order: number
}

export interface TmdbMovie {
  id: number
  title: string
  original_title: string
  overview: string
  poster_path: string | null
  backdrop_path: string | null
  release_date: string
  vote_average: number
  vote_count: number
  genre_ids: number[]
  genres: Array<{ id: number; name: string }>
  runtime: number | null
  imdb_id: string | null
  original_language: string
  alternative_titles?: TmdbAlternativeTitle[]
  tagline?: string
  status?: string
  popularity?: number
  homepage?: string | null
  budget?: number
  revenue?: number
  credits?: { cast: TmdbCastMember[] }
  videos?: { results: TmdbVideo[] }
}

export interface TmdbTvShow {
  id: number
  name: string
  original_name: string
  overview: string
  poster_path: string | null
  backdrop_path: string | null
  first_air_date: string
  vote_average: number
  vote_count: number
  genre_ids: number[]
  genres: Array<{ id: number; name: string }>
  number_of_seasons: number
  number_of_episodes: number
  seasons: TmdbSeason[]
  original_language: string
  external_ids?: { imdb_id: string | null }
  alternative_names?: TmdbAlternativeName[]
  tagline?: string
  status?: string
  popularity?: number
  homepage?: string | null
  last_air_date?: string | null
  networks?: Array<{ id: number; name: string }>
  credits?: { cast: TmdbCastMember[] }
  videos?: { results: TmdbVideo[] }
}

export interface TmdbSeason {
  id: number
  season_number: number
  name: string
  overview: string
  poster_path: string | null
  air_date: string | null
  episode_count: number
  episodes?: TmdbEpisode[]
}

export interface TmdbEpisode {
  id: number
  episode_number: number
  season_number: number
  name: string
  overview: string
  still_path: string | null
  air_date: string
  vote_average: number
  runtime: number | null
}

export interface TmdbSearchResult<T> {
  page: number
  results: T[]
  total_pages: number
  total_results: number
}

export interface TmdbTrendingItem {
  id: number
  media_type: 'movie' | 'tv'
  title?: string
  name?: string
  overview: string
  poster_path: string | null
  backdrop_path: string | null
  release_date?: string
  first_air_date?: string
  vote_average: number
  genre_ids: number[]
}

export interface TmdbImageLogo {
  file_path: string
  iso_639_1: string | null
}

export interface TmdbImagesResponse {
  logos: TmdbImageLogo[]
}
