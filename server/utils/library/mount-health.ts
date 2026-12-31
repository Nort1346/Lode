import { execFile } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createLogger } from '#server/utils/logger'

const log = createLogger('MountWatchdog')

// A bind mount whose host-side rclone mount dropped goes stale: the path
// still exists in the container, but every access hangs or fails with EIO /
// ESTALE, and only recreating the container re-establishes the bind. The
// watchdog probes the configured disks and, once the mount was healthy and
// then fails repeatedly, exits so Docker restarts Lode with fresh binds.
// Cooldowns keep a permanently dead mount from turning into a tight
// restart loop.
export const MOUNT_SELF_RESTART_FAILURE_THRESHOLD = 3
export const MOUNT_SELF_RESTART_COOLDOWN_MS = 10 * 60 * 1000
export const MOUNT_PROBE_TIMEOUT_MS = 5000
export const MOUNT_WATCHDOG_INTERVAL_MS = 60 * 1000

export interface MountProbeResult {
  ok: boolean
  failed: string[]
}

// `df` on a stale FUSE mount can hang instead of erroring, so each probe is
// bounded by a timeout. A path counts as healthy only when df answers with a
// data line; any error or timeout marks it failed. Never throws.
export async function probeMountPaths(paths: string[], timeoutMs = MOUNT_PROBE_TIMEOUT_MS): Promise<MountProbeResult> {
  const results = await Promise.allSettled(
    paths.map(
      (path) =>
        new Promise<void>((resolvePromise, reject) => {
          execFile('df', ['-k', path], { timeout: timeoutMs }, (err, stdout) => {
            if (err !== null) {
              reject(err)
              return
            }
            if (stdout.trim().split('\n').length < 2) {
              reject(new Error(`no df data for ${path}`))
              return
            }
            resolvePromise()
          })
        })
    )
  )
  const failed = paths.filter((_, index) => results[index]?.status === 'rejected')
  return { ok: failed.length === 0, failed }
}

export interface MountWatchdogState {
  consecutiveFailures: number
  // Set once a probe succeeds: only a mount that was healthy and then died
  // justifies restarting, not a misconfigured path that never worked.
  armed: boolean
}

export const initialMountWatchdogState: MountWatchdogState = { consecutiveFailures: 0, armed: false }

export type MountWatchdogAction = 'healthy' | 'degraded' | 'restart'

export function shouldSelfRestart(consecutiveFailures: number, lastRestartAt: number | null, now: number): boolean {
  if (consecutiveFailures < MOUNT_SELF_RESTART_FAILURE_THRESHOLD) return false
  return lastRestartAt === null || now - lastRestartAt >= MOUNT_SELF_RESTART_COOLDOWN_MS
}

export function evaluateMountTick(
  state: MountWatchdogState,
  probeOk: boolean,
  now: number,
  lastRestartAt: number | null
): { state: MountWatchdogState; action: MountWatchdogAction } {
  if (probeOk) {
    return { state: { consecutiveFailures: 0, armed: true }, action: 'healthy' }
  }
  const next: MountWatchdogState = { consecutiveFailures: state.consecutiveFailures + 1, armed: state.armed }
  if (next.armed && shouldSelfRestart(next.consecutiveFailures, lastRestartAt, now)) {
    return { state: next, action: 'restart' }
  }
  return { state: next, action: 'degraded' }
}

// The last self-restart timestamp lives in the data dir (same resolution as
// the SQLite driver) so the cooldown survives the restart it caused. Reading
// or writing the marker is best-effort: on failure the watchdog still works
// within a single process lifetime.
function markerPath(): string {
  const override = process.env.DB_DATA_DIR
  const dataDir = resolve(process.cwd(), override !== undefined && override !== '' ? override : '.data')
  return resolve(dataDir, 'mount-self-restart.json')
}

export function readLastSelfRestart(): number | null {
  try {
    const parsed: unknown = JSON.parse(readFileSync(markerPath(), 'utf8'))
    if (typeof parsed === 'object' && parsed !== null && 'at' in parsed) {
      const at = (parsed as { at: unknown }).at
      return typeof at === 'number' && Number.isFinite(at) ? at : null
    }
    return null
  } catch {
    return null
  }
}

export function writeSelfRestartMarker(now: number): void {
  try {
    mkdirSync(resolve(markerPath(), '..'), { recursive: true })
    writeFileSync(markerPath(), JSON.stringify({ at: now }))
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    log.warn(`mount self-restart marker write failed: ${msg}`)
  }
}
