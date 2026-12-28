import type { WatchPreference } from '#shared/watch'
import { isWatchPreference } from '#shared/watch'
import { getReposAsync } from '#server/repositories'

interface WatchPreferenceBody {
  target?: unknown
}

export default defineEventHandler(async (event): Promise<{ preferredTarget: WatchPreference }> => {
  const session = await getUserSession(event)
  if (!session.user) {
    throw createError({ statusCode: 401, statusMessage: 'Not authenticated' })
  }

  const body = await readBody<WatchPreferenceBody>(event)
  const target = body?.target
  if (!isWatchPreference(target)) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid watch preference' })
  }

  const repos = await getReposAsync()
  await repos.users.update(session.user.id, {
    watchPreferredTarget: target === 'auto' ? null : target
  })

  return { preferredTarget: target }
})
