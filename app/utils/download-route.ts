import type { Download } from '~/types/downloads'

// Browse detail route for a download, or null when the row has no TMDB
// identity to link to (manual adds, games/books/music, or a row saved
// before tmdbId/mediaType were recorded). Both fields must be present and
// valid: guessing from savePath would route a movies row to a TMDB id that
// does not exist.
export function getDownloadBrowsePath(dl: Pick<Download, 'tmdbId' | 'mediaType'>): string | null {
  if (dl.tmdbId === null || !Number.isInteger(dl.tmdbId) || dl.tmdbId <= 0) return null
  if (dl.mediaType === 'movie') return `/browse/movie/${dl.tmdbId}`
  if (dl.mediaType === 'tv') return `/browse/tv/${dl.tmdbId}`
  return null
}
