import {
  MOUNT_WATCHDOG_INTERVAL_MS,
  evaluateMountTick,
  initialMountWatchdogState,
  probeMountPaths,
  readLastSelfRestart,
  waitForOrganizeIdle,
  writeSelfRestartMarker,
  type MountWatchdogState
} from '#server/utils/library/mount-health'
import { hasOrganizeInflight } from '#server/utils/torrents/torrent-sync'
import { createLogger } from '#server/utils/logger'

const log = createLogger('MountWatchdog')

// Opt-in (NUXT_MOUNT_SELF_RESTART=true). Probes the configured library and
// staging disks; when a previously healthy bind mount goes stale, Lode exits
// and Docker's `restart: unless-stopped` recreates the container with fresh
// bind mounts - the same recovery a manual restart performs, done on its own.
// The organize retry in torrent-sync handles mounts that recover on their
// own; this watchdog is only for mounts that never come back.
export default defineNitroPlugin((nitroApp) => {
  const config = useRuntimeConfig()
  if (config.mountSelfRestart !== true) return

  const paths = [
    config.savePathMovies,
    config.savePathSeries,
    config.downloadPathMovies,
    config.downloadPathSeries
  ]
    .filter((value): value is string => typeof value === 'string' && value !== '')
    .filter((value, index, all) => all.indexOf(value) === index)

  if (paths.length === 0) {
    log.warn('mount self-restart enabled but no library/staging paths are configured')
    return
  }

  log.info(`mount watchdog started, probing: ${paths.join(', ')}`)
  let state: MountWatchdogState = { ...initialMountWatchdogState }

  const interval = setInterval(() => {
    void (async () => {
      const probe = await probeMountPaths(paths)
      const { state: next, action } = evaluateMountTick(
        state,
        probe.ok,
        Date.now(),
        readLastSelfRestart()
      )
      state = next
      if (action === 'healthy') return
      if (action === 'degraded') {
        log.warn(
          `mount probe failed (${next.consecutiveFailures} consecutive): ${probe.failed.join(', ')}`
        )
        return
      }
      writeSelfRestartMarker(Date.now())
      log.error(
        `mounts stale after ${next.consecutiveFailures} consecutive probes (${probe.failed.join(', ')}); exiting so Docker recreates the container with fresh bind mounts`
      )
      // Let a running import finish first if it is about to; a hung import on
      // the stale mount gives up after a bounded wait and the retry heals it.
      await waitForOrganizeIdle(() => hasOrganizeInflight())
      setTimeout(() => process.exit(1), 500)
    })()
  }, MOUNT_WATCHDOG_INTERVAL_MS)

  nitroApp.hooks.hook('close', () => {
    clearInterval(interval)
    log.info('mount watchdog stopped')
  })
})
