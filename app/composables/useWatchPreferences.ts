import type { WatchPreference } from '#shared/watch'
import { WATCH_PREFERENCES } from '#shared/watch'

export function useWatchPreferences() {
  const { t } = useI18n()

  function labelFor(value: WatchPreference): string {
    const labels: Record<WatchPreference, string> = {
      auto: t('watch.defaultAuto'),
      moonfin: t('watch.moonfin'),
      swiftfin: t('watch.swiftfin'),
      findroid: t('watch.findroid'),
      infuse: t('watch.infuse'),
      'jellyfin-web': t('watch.jellyfinWeb'),
      plex: t('watch.plex'),
      'plex-web': t('watch.plexWeb'),
      emby: t('watch.emby'),
      'emby-web': t('watch.embyWeb')
    }
    return labels[value]
  }

  const options = computed(() => WATCH_PREFERENCES.map((value) => ({ value, label: labelFor(value) })))

  return { labelFor, options }
}
