import type { WatchPreference } from '#shared/watch'
import { isWatchPreference } from '#shared/watch'
import { getReposAsync } from '#server/repositories'
import { getSetting } from '#server/utils/settings'
import { SETTINGS } from '#server/types/settings'

export async function resolveWatchPreference(userId: string): Promise<WatchPreference> {
  const repos = await getReposAsync()
  const user = await repos.users.findById(userId)
  if (isWatchPreference(user?.watchPreferredTarget)) return user.watchPreferredTarget

  const adminDefault = await getSetting(SETTINGS.WATCH_DEFAULT_PLAYER)
  return isWatchPreference(adminDefault) ? adminDefault : 'auto'
}
