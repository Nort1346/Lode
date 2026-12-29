import { describe, it, expect } from 'vitest'
import { getDownloadBrowsePath } from '~/utils/download-route'

describe('getDownloadBrowsePath', () => {
  it('links a movie download to its browse detail page', () => {
    expect(getDownloadBrowsePath({ tmdbId: 550, mediaType: 'movie' })).toBe('/browse/movie/550')
  })

  it('links a tv download to its browse detail page', () => {
    expect(getDownloadBrowsePath({ tmdbId: 1399, mediaType: 'tv' })).toBe('/browse/tv/1399')
  })

  it('returns null when tmdbId is missing', () => {
    expect(getDownloadBrowsePath({ tmdbId: null, mediaType: 'movie' })).toBeNull()
    expect(getDownloadBrowsePath({ tmdbId: null, mediaType: null })).toBeNull()
  })

  it('returns null for non-positive or non-integer tmdbIds', () => {
    expect(getDownloadBrowsePath({ tmdbId: 0, mediaType: 'movie' })).toBeNull()
    expect(getDownloadBrowsePath({ tmdbId: -1, mediaType: 'tv' })).toBeNull()
    expect(getDownloadBrowsePath({ tmdbId: 12.5, mediaType: 'movie' })).toBeNull()
    expect(getDownloadBrowsePath({ tmdbId: Number.NaN, mediaType: 'movie' })).toBeNull()
  })

  it('returns null when mediaType is missing or unknown', () => {
    expect(getDownloadBrowsePath({ tmdbId: 550, mediaType: null })).toBeNull()
    expect(getDownloadBrowsePath({ tmdbId: 550, mediaType: 'book' as 'movie' | 'tv' | null })).toBeNull()
  })
})
