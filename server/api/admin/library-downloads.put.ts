import { putSetting } from '#server/utils/settings'
import { SETTINGS } from '#server/types/settings'

export default defineEventHandler(async (event) => {
  const admin = await requireAdmin(event)
  const body = await readBody<{ blockInLibrary?: boolean }>(event)

  // readBody typing is a compile-time cast only, so a JSON string would slip
  // through: `"false"` is truthy and would enable the block.
  const blockInLibrary = body.blockInLibrary
  if (blockInLibrary !== undefined && typeof blockInLibrary !== 'boolean') {
    throw createError({ statusCode: 400, statusMessage: 'blockInLibrary must be a boolean' })
  }

  if (blockInLibrary !== undefined) {
    await putSetting(SETTINGS.BLOCK_DOWNLOADS_IN_LIBRARY, blockInLibrary ? 'true' : 'false')
  }

  await logActivity(event, {
    action: 'library_downloads_update',
    userId: admin.id,
    username: admin.username,
    details: JSON.stringify({ blockInLibrary })
  })

  return { success: true }
})
