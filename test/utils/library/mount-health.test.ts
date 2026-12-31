import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// execFile is mocked so probes can be made to succeed, fail or hang without
// a real df / filesystem. The callback-style signature matches what
// promisify(execFile) expects.
const mockExecFile = vi.hoisted(() => vi.fn())
vi.mock('node:child_process', () => ({ execFile: mockExecFile }))

import {
  MOUNT_SELF_RESTART_COOLDOWN_MS,
  MOUNT_SELF_RESTART_FAILURE_THRESHOLD,
  evaluateMountTick,
  initialMountWatchdogState,
  probeMountPaths,
  readLastSelfRestart,
  shouldSelfRestart,
  writeSelfRestartMarker,
  type MountWatchdogState
} from '#server/utils/library/mount-health'

type Cb = (err: Error | null, stdout: string, stderr: string) => void

// Some module in the import chain (pino) also touches execFile during
// setup; only calls with a real callback are probes.
function invokeCb(args: unknown[], err: Error | null, stdout: string): void {
  const cb = args[args.length - 1]
  if (typeof cb === 'function') (cb as Cb)(err, stdout, '')
}

function dfSucceeds(stdout = 'Filesystem 1K-blocks Used Available\n/dev/x 100 10 90\n'): void {
  mockExecFile.mockImplementation((...args: unknown[]) => {
    invokeCb(args, null, stdout)
  })
}

describe('probeMountPaths', () => {
  beforeEach(() => mockExecFile.mockReset())

  it('reports ok when df answers with data for every path', async () => {
    dfSucceeds()
    await expect(probeMountPaths(['/mnt/a', '/mnt/b'])).resolves.toEqual({ ok: true, failed: [] })
  })

  it('lists the failing paths', async () => {
    let call = 0
    mockExecFile.mockImplementation((...args: unknown[]) => {
      call++
      if (call === 1) invokeCb(args, null, 'Filesystem 1K-blocks\n/dev/x 100 10 90\n')
      else invokeCb(args, Object.assign(new Error('df hung'), { code: 'ETIMEDOUT' }), '')
    })
    await expect(probeMountPaths(['/mnt/ok', '/mnt/dead'])).resolves.toEqual({ ok: false, failed: ['/mnt/dead'] })
  })

  it('treats an empty df answer as unhealthy', async () => {
    dfSucceeds('')
    await expect(probeMountPaths(['/mnt/a'])).resolves.toEqual({ ok: false, failed: ['/mnt/a'] })
  })
})

describe('shouldSelfRestart', () => {
  const now = 1_000_000_000

  it('requires the failure threshold', () => {
    expect(shouldSelfRestart(MOUNT_SELF_RESTART_FAILURE_THRESHOLD - 1, null, now)).toBe(false)
    expect(shouldSelfRestart(MOUNT_SELF_RESTART_FAILURE_THRESHOLD, null, now)).toBe(true)
  })

  it('respects the cooldown after a previous self-restart', () => {
    expect(shouldSelfRestart(3, now - 60_000, now)).toBe(false)
    expect(shouldSelfRestart(3, now - MOUNT_SELF_RESTART_COOLDOWN_MS, now)).toBe(true)
  })
})

describe('evaluateMountTick', () => {
  const now = 1_000_000_000

  it('arms on the first healthy probe and resets the counter', () => {
    const { state, action } = evaluateMountTick({ consecutiveFailures: 2, armed: false }, true, now, null)
    expect(action).toBe('healthy')
    expect(state).toEqual({ consecutiveFailures: 0, armed: true })
  })

  it('never restarts while unarmed', () => {
    let state: MountWatchdogState = { ...initialMountWatchdogState }
    for (let i = 0; i < 5; i++) {
      const result = evaluateMountTick(state, false, now, null)
      state = result.state
      expect(result.action).toBe('degraded')
    }
    expect(state.consecutiveFailures).toBe(5)
  })

  it('restarts after the threshold once armed', () => {
    let state: MountWatchdogState = { consecutiveFailures: 0, armed: true }
    let action = ''
    for (let i = 0; i < MOUNT_SELF_RESTART_FAILURE_THRESHOLD; i++) {
      const result = evaluateMountTick(state, false, now, null)
      state = result.state
      action = result.action
    }
    expect(action).toBe('restart')
  })

  it('holds off during the cooldown after a self-restart', () => {
    const state: MountWatchdogState = { consecutiveFailures: 2, armed: true }
    const { action } = evaluateMountTick(state, false, now, now - 60_000)
    expect(action).toBe('degraded')
  })
})

describe('self-restart marker', () => {
  let dataDir = ''

  beforeEach(async () => {
    dataDir = await mkdtemp(join(tmpdir(), 'lode-mount-'))
    vi.stubEnv('DB_DATA_DIR', dataDir)
  })

  afterEach(async () => {
    vi.unstubAllEnvs()
    await rm(dataDir, { recursive: true, force: true })
  })

  it('round-trips the last restart timestamp', () => {
    expect(readLastSelfRestart()).toBeNull()
    writeSelfRestartMarker(123_456)
    expect(readLastSelfRestart()).toBe(123_456)
  })
})
