import { getSetting } from '#server/utils/settings'
import { SETTINGS } from '#server/types/settings'

export default defineEventHandler(async () => {
  return {
    blockInLibrary: (await getSetting(SETTINGS.BLOCK_DOWNLOADS_IN_LIBRARY)) === 'true'
  }
})
