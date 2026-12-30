import { getMovieDetails, getImageUrl, pickTrailer, trailerEmbedUrl } from '#server/utils/tmdb'
import { markInLibrary } from '#server/utils/browse-utils'
import { getActiveSyncProviders } from '#server/utils/sync'

export default defineEventHandler(async (event) => {
  const session = await getUserSession(event)
  if (!session.user) {
    throw createError({ statusCode: 401, statusMessage: 'Not authenticated' })
  }

  const providers = await getActiveSyncProviders()
  const libraryProvider = providers.find((p) => typeof p.isItemInLibrary === 'function')

  const id = Number(getRouterParam(event, 'id'))
  if (isNaN(id)) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid movie ID' })
  }

  const locale = (getQuery(event).locale as string | undefined) ?? 'en'

  let movie
  try {
    movie = await getMovieDetails(id, locale)
  } catch {
    throw createError({ statusCode: 502, statusMessage: 'Failed to fetch movie details from TMDB' })
  }

  const trailer = pickTrailer(movie.videos?.results)
  const rawMovie = {
    id: movie.id,
    title: movie.title,
    originalTitle: movie.original_title,
    originalLanguage: movie.original_language,
    overview: movie.overview,
    posterUrl: getImageUrl(movie.poster_path, 'w780'),
    backdropUrl: getImageUrl(movie.backdrop_path, 'original'),
    releaseDate: movie.release_date,
    rating: movie.vote_average,
    voteCount: movie.vote_count,
    runtime: movie.runtime,
    genres: movie.genres,
    imdbId: movie.imdb_id,
    tagline: movie.tagline ?? '',
    status: movie.status ?? '',
    trailerUrl: trailer !== null ? trailerEmbedUrl(trailer) : null,
    cast: (movie.credits?.cast ?? [])
      .slice(0, 12)
      .map((c) => ({
        id: c.id,
        name: c.name,
        character: c.character,
        profileUrl: getImageUrl(c.profile_path, 'w185')
      }))
  }

  const [marked] = await markInLibrary([rawMovie], libraryProvider)

  return { movie: marked }
})
