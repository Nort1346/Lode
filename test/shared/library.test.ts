import { describe, expect, it } from 'vitest'
import type { LibraryItem } from '#shared/library'
import { deduplicateLibraryItems, LIBRARY_PAGE_SIZE, libraryItemKey, normalizeLibraryText } from '#shared/library'

function item(overrides: Partial<LibraryItem> = {}): LibraryItem {
  return {
    id: 'item-1',
    type: 'movie',
    tmdbId: null,
    title: 'Amélie',
    originalTitle: null,
    year: 2001,
    overview: '',
    rating: null,
    officialRating: null,
    runtimeMinutes: null,
    episodeCount: null,
    seasonCount: null,
    genres: [],
    posterUrl: null,
    backdropUrl: null,
    addedAt: null,
    ...overrides
  }
}

describe('libraryItemKey', () => {
  it('uses the TMDB id when present', () => {
    expect(libraryItemKey(item({ tmdbId: 438631 }))).toBe('movie:tmdb:438631')
  })

  it('falls back to normalized title and year', () => {
    const key = libraryItemKey(item({ title: 'Amélie', year: 2001 }))
    expect(key).toBe(libraryItemKey(item({ title: 'Amelie', year: 2001 })))
    expect(key).not.toBe(libraryItemKey(item({ title: 'Amelie', year: 2010 })))
  })

  it('keeps movies and series with the same title apart', () => {
    expect(libraryItemKey(item({ title: 'Dune' }))).not.toBe(libraryItemKey(item({ type: 'series', title: 'Dune' })))
  })
})

describe('deduplicateLibraryItems', () => {
  it('keeps only the first entry for a repeated TMDB id', () => {
    const first = item({ id: 'a', tmdbId: 438631, title: 'Dune' })
    const second = item({ id: 'b', tmdbId: 438631, title: 'Dune (4K)' })
    const other = item({ id: 'c', tmdbId: 550, title: 'Fight Club' })

    expect(deduplicateLibraryItems([first, second, other])).toEqual([first, other])
  })

  it('dedupes items without TMDB ids by title and year', () => {
    const first = item({ id: 'a', title: 'Amélie' })
    const second = item({ id: 'b', title: 'Amelie' })

    expect(deduplicateLibraryItems([first, second])).toEqual([first])
  })

  it('does not mutate the input', () => {
    const items = [item({ id: 'a' }), item({ id: 'a' })]
    const original = [...items]
    deduplicateLibraryItems(items)
    expect(items).toEqual(original)
  })

  it('exposes a page size that fits the six-column grid', () => {
    expect(LIBRARY_PAGE_SIZE).toBe(24)
  })
})

describe('normalizeLibraryText', () => {
  it('is shared with the app search util', () => {
    expect(normalizeLibraryText('  Amélie  ')).toBe('  amelie  ')
  })
})
