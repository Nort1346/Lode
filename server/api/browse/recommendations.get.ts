import { getRecommendations, getLogosForItems, getImageUrl } from '#server/utils/tmdb'
import { markInLibrary } from '#server/utils/browse-utils'
import { getActiveSyncProviders } from '#server/utils/sync'
import type { RecommendationItem } from '#server/types/browse'

export default defineEventHandler(async (event) => {
  const session = await getUserSession(event)
  if (!session.user) {
    throw createError({ statusCode: 401, statusMessage: 'Not authenticated' })
  }

  const query = getQuery(event)
  const rawType = query.type as string
  const id = Number(query.id)
  const locale = (query.locale as string) ?? 'en'

  if (!['movie', 'tv'].includes(rawType) || isNaN(id)) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid params' })
  }
  const type = rawType as 'movie' | 'tv'

  try {
    const providers = await getActiveSyncProviders()
    const libraryProvider = providers.find((p) => typeof p.isItemInLibrary === 'function')

    const data = await getRecommendations(type, id, locale)
    const sliced = data.results.slice(0, 14)

    const logoMap = await getLogosForItems(
      sliced.map((item) => ({ id: item.id, media_type: type })),
      locale
    )

    const items: RecommendationItem[] = sliced
      .filter((item) => item.poster_path !== null)
      .map((item) => ({
        id: item.id,
        type,
        title: 'title' in item ? item.title : item.name,
        overview: item.overview,
        posterUrl: getImageUrl(item.poster_path),
        backdropUrl: getImageUrl(item.backdrop_path ?? null, 'w780'),
        year: ('release_date' in item ? item.release_date : item.first_air_date).slice(0, 4),
        rating: item.vote_average,
        inLibrary: false,
        logoUrl: logoMap.get(item.id) ?? null
      }))

    const marked = await markInLibrary(items, libraryProvider)
    return { items: marked }
  } catch (err) {
    throw createError({
      statusCode: 502,
      statusMessage: `TMDB API error: ${err instanceof Error ? err.message : 'unknown'}`
    })
  }
})
