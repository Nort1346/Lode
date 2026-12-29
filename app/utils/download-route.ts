import type { Download } from '~/types/downloads'

// Null when the row has no TMDB identity (manual adds, games/books/music).
// Never guess from savePath: such rows have no detail page to link to.
export function getDownloadBrowsePath(dl: Pick<Download, 'tmdbId' | 'mediaType'>): string | null {
  if (dl.tmdbId === null || !Number.isInteger(dl.tmdbId) || dl.tmdbId <= 0) return null
  if (dl.mediaType === 'movie') return `/browse/movie/${dl.tmdbId}`
  if (dl.mediaType === 'tv') return `/browse/tv/${dl.tmdbId}`
  return null
}
