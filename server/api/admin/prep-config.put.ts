import { putSetting } from '#server/utils/settings'
import { SETTINGS } from '#server/types/settings'

export default defineEventHandler(async (event) => {
  const admin = await requireAdmin(event)
  const body = await readBody<{ enabled?: boolean; delaySeconds?: number }>(event)
  const delaySeconds =
    body.delaySeconds !== undefined && Number.isFinite(body.delaySeconds)
      ? Math.max(0, Math.min(1200, Math.round(body.delaySeconds)))
      : undefined

  if (body.enabled !== undefined) {
    await putSetting(SETTINGS.PREP_COUNTDOWN_ENABLED, body.enabled ? 'true' : 'false')
  }

  if (delaySeconds !== undefined) {
    await putSetting(SETTINGS.PREP_DELAY_SECONDS, String(delaySeconds))
  }

  await logActivity(event, {
    action: 'prep_config_update',
    userId: admin.id,
    username: admin.username,
    details: JSON.stringify({ enabled: body.enabled, delaySeconds })
  })

  return { success: true }
})
