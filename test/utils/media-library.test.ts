import { describe, expect, it, vi } from 'vitest'
import type { MediaServerItemDto } from '#server/types/media-library'
import type { LibraryItem } from '#shared/library'

const mockGetLibraryArtwork = vi.hoisted(() => vi.fn())
const mockHasLibraryArtwork = vi.hoisted(() => vi.fn())

vi.mock('#server/utils/tmdb', () => ({
  getLibraryArtwork: mockGetLibraryArtwork,
  hasLibraryArtwork: mockHasLibraryArtwork
}))

import { enrichLibraryArtwork, mapMediaLibraryItem, summarizeLibrary } from '#server/utils/media-library'

function movie(overrides: Partial<MediaServerItemDto> = {}): MediaServerItemDto {
  return {
    Id: 'movie-1',
    Name: 'Dune',
    Type: 'Movie',
    ...overrides
  }
}

describe('mapMediaLibraryItem', () => {
  it('normalizes a movie into the library shape', () => {
    const item = mapMediaLibraryItem(
      movie({
        Name: '  Dune  ',
        OriginalTitle: 'Dune',
        Overview: '  A desert epic.  ',
        ProductionYear: 2021,
        CommunityRating: 8.1,
        OfficialRating: 'PG-13',
        RunTimeTicks: 93_000_000_000,
        Genres: ['Sci-Fi', ' Sci-Fi ', 'Adventure', ''],
        ProviderIds: { Tmdb: '438631' },
        ImageTags: { Primary: 'poster-tag' },
        BackdropImageTags: ['backdrop-tag'],
        DateCreated: '2024-03-01T12:00:00.0000000Z'
      })
    )

    expect(item).toEqual({
      id: 'movie-1',
      type: 'movie',
      tmdbId: 438631,
      title: 'Dune',
      originalTitle: null,
      year: 2021,
      overview: 'A desert epic.',
      rating: 8.1,
      officialRating: 'PG-13',
      runtimeMinutes: 155,
      episodeCount: null,
      seasonCount: null,
      genres: ['Sci-Fi', 'Adventure'],
      posterUrl: '/api/library/image/movie-1?type=Primary&tag=poster-tag&width=400',
      backdropUrl: '/api/library/image/movie-1?type=Backdrop&tag=backdrop-tag&width=1280&index=0',
      addedAt: '2024-03-01T12:00:00.0000000Z'
    })
  })

  it('keeps a distinct original title and falls back to the premiere year', () => {
    const item = mapMediaLibraryItem(
      movie({
        Name: 'The Intouchables',
        OriginalTitle: 'Intouchables',
        PremiereDate: '2011-11-02T00:00:00.0000000Z'
      })
    )

    expect(item?.originalTitle).toBe('Intouchables')
    expect(item?.year).toBe(2011)
    expect(item?.runtimeMinutes).toBeNull()
    expect(item?.rating).toBeNull()
    expect(item?.posterUrl).toBeNull()
  })

  it('normalizes a series with season and episode counts', () => {
    const item = mapMediaLibraryItem({
      Id: 'series-1',
      Name: 'Severance',
      Type: 'Series',
      RecursiveItemCount: 19,
      ChildCount: 2,
      ProductionYear: 2022,
      Genres: ['Drama', 'Mystery']
    })

    expect(item).toMatchObject({
      id: 'series-1',
      type: 'series',
      title: 'Severance',
      episodeCount: 19,
      seasonCount: 2,
      runtimeMinutes: null
    })
  })

  it('treats zero and negative counts as unknown', () => {
    const item = mapMediaLibraryItem({
      Id: 'series-2',
      Name: 'Empty Show',
      Type: 'Series',
      RecursiveItemCount: 0,
      ChildCount: -2
    })

    expect(item?.episodeCount).toBeNull()
    expect(item?.seasonCount).toBeNull()
  })

  it('ignores items that are not movies or series', () => {
    expect(mapMediaLibraryItem({ Id: 'episode-1', Name: 'Pilot', Type: 'Episode' })).toBeNull()
    expect(mapMediaLibraryItem({ Id: 'folder-1', Name: 'Movies', Type: 'Folder' })).toBeNull()
  })

  it('ignores items without an id or title', () => {
    expect(mapMediaLibraryItem({ Id: '  ', Name: 'Dune', Type: 'Movie' })).toBeNull()
    expect(mapMediaLibraryItem({ Id: 'movie-2', Name: '  ', Type: 'Movie' })).toBeNull()
  })
})

function libraryItem(overrides: Partial<LibraryItem> = {}): LibraryItem {
  return {
    id: 'm1',
    type: 'movie',
    tmdbId: 438631,
    title: 'Dune',
    originalTitle: null,
    year: 2021,
    overview: '',
    rating: null,
    officialRating: null,
    runtimeMinutes: null,
    episodeCount: null,
    seasonCount: null,
    genres: [],
    posterUrl: '/api/library/image/m1?type=Primary',
    backdropUrl: null,
    addedAt: null,
    ...overrides
  }
}

describe('enrichLibraryArtwork', () => {
  it('prefers direct TMDB URLs over the media server image', async () => {
    mockHasLibraryArtwork.mockReturnValue(false)
    mockGetLibraryArtwork.mockResolvedValue({
      posterUrl: 'https://image.tmdb.org/t/p/w500/dune.jpg',
      backdropUrl: 'https://image.tmdb.org/t/p/w1280/dune-backdrop.jpg'
    })

    const [result] = await enrichLibraryArtwork([libraryItem()])

    expect(result?.posterUrl).toBe('https://image.tmdb.org/t/p/w500/dune.jpg')
    expect(result?.backdropUrl).toBe('https://image.tmdb.org/t/p/w1280/dune-backdrop.jpg')
    expect(mockGetLibraryArtwork).toHaveBeenCalledWith('movie', 438631)
  })

  it('keeps the media server image when TMDB has no poster', async () => {
    mockHasLibraryArtwork.mockReturnValue(false)
    mockGetLibraryArtwork.mockResolvedValue({ posterUrl: null, backdropUrl: null })

    const [result] = await enrichLibraryArtwork([libraryItem()])

    expect(result?.posterUrl).toBe('/api/library/image/m1?type=Primary')
  })

  it('skips items without a TMDB id', async () => {
    mockHasLibraryArtwork.mockReturnValue(false)
    mockGetLibraryArtwork.mockReset()

    const [result] = await enrichLibraryArtwork([libraryItem({ tmdbId: null })])

    expect(result?.posterUrl).toBe('/api/library/image/m1?type=Primary')
    expect(mockGetLibraryArtwork).not.toHaveBeenCalled()
  })

  it('keeps the fallback when a TMDB lookup fails', async () => {
    mockHasLibraryArtwork.mockReturnValue(false)
    mockGetLibraryArtwork.mockRejectedValue(new Error('offline'))

    const [result] = await enrichLibraryArtwork([
      libraryItem({ id: 'a', tmdbId: 1 }),
      libraryItem({ id: 'b', tmdbId: 2 })
    ])

    expect(result?.posterUrl).toBe('/api/library/image/m1?type=Primary')
  })
})

describe('summarizeLibrary', () => {
  it('counts movies, series, episodes and unique genres', () => {
    const items = [
      mapMediaLibraryItem(movie({ Id: 'm1', Genres: ['Sci-Fi', 'Adventure'] })),
      mapMediaLibraryItem(movie({ Id: 'm2', Genres: ['Adventure'] })),
      mapMediaLibraryItem({
        Id: 's1',
        Name: 'Severance',
        Type: 'Series',
        RecursiveItemCount: 19,
        Genres: ['Drama']
      })
    ].filter((item) => item !== null)

    expect(summarizeLibrary(items)).toEqual({
      movies: 2,
      series: 1,
      episodes: 19,
      genres: 3
    })
  })
})
