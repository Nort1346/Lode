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

// Mountpoints currently listed in /proc/self/mounts, with the octal escapes
// the kernel uses for special characters unescaped. Returns null when the
// file is unreadable (non-Linux runtimes), in which case the df probe below
// is the only check.
export function parseMountPoints(content: string): Set<string> {
  const points = new Set<string>()
  for (const line of content.split('\n')) {
    const fields = line.split(' ')
    const mountpoint = fields[1]
    if (mountpoint !== undefined) {
      points.add(mountpoint.replace(/\\(040|011|012|134)/g, (_match, code: string) => String.fromCharCode(Number.parseInt(code, 8))))
    }
  }
  return points
}

function readMountPoints(): Set<string> | null {
  try {
    return parseMountPoints(readFileSync('/proc/self/mounts', 'utf8'))
  } catch {
    return null
  }
}

function normalizeMountPath(path: string): string {
  let normalized = path
  while (normalized.length > 1 && normalized.endsWith('/')) {
    normalized = normalized.slice(0, -1)
  }
  return normalized
}

// A configured path is covered when a non-root mountpoint is the path itself
// or one of its ancestors: library/staging paths are usually subdirectories
// of the bind mount (e.g. /mnt/storage/streaming/Movies under
// /mnt/storage/streaming), not mountpoints themselves. The root mountpoint
// never counts - every path sits under it, so it would hide a clean unmount.
export function isPathCoveredByMount(path: string, mountPoints: Set<string>): boolean {
  const target = normalizeMountPath(path)
  for (const point of mountPoints) {
    const mountpoint = normalizeMountPath(point)
    if (mountpoint === '/' || mountpoint === '') continue
    if (target === mountpoint || target.startsWith(`${mountpoint}/`)) return true
  }
  return false
}

// A path counts as healthy only when a mountpoint still covers it AND df
// answers within the timeout. The mountpoint check catches a clean unmount
// (the path still exists as a plain directory, so df alone would report
// success); the df check catches a stale mount that is still listed but hangs
// or errors. Never throws.
export async function probeMountPaths(paths: string[], timeoutMs = MOUNT_PROBE_TIMEOUT_MS): Promise<MountProbeResult> {
  const mountPoints = readMountPoints()
  const failed: string[] = []
  const toProbe: string[] = []
  for (const path of paths) {
    if (mountPoints !== null && !isPathCoveredByMount(path, mountPoints)) {
      failed.push(path)
    } else {
      toProbe.push(path)
    }
  }
  const results = await Promise.allSettled(
    toProbe.map(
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
  for (const [index, result] of results.entries()) {
    if (result.status === 'rejected') failed.push(toProbe[index] ?? '')
  }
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

// Waits for in-flight imports to finish before a self-restart, so exiting
// does not cut a copy short. Bounded: on a stale mount the import itself may
// hang, and waiting forever would defeat the restart. Returns false on timeout.
export async function waitForOrganizeIdle(
  isBusy: () => boolean,
  timeoutMs = 30_000,
  pollMs = 1000,
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
): Promise<boolean> {
  const deadline = Date.now() + timeoutMs
  while (isBusy()) {
    if (Date.now() >= deadline) return false
    await sleep(pollMs)
  }
  return true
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
