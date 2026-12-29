import type { Download } from '~/types/downloads'

export function hasWaitPhase(countdownEnabled: boolean, delaySeconds: number): boolean {
  return countdownEnabled && delaySeconds > 0
}

// Percent of the library import phase. A live copy reports real bytes; a
// settled import ('done', 'skipped' or 'failed') counts as done for the
// notification gate. A 'pending' row without a live entry (right after a
// restart, before the retry sweep) is still at zero.
export function computeImportPercent(dl: Download): number {
  if (dl.organizeProgress) return dl.organizeProgress.percent
  if (dl.organizeStatus === 'pending') return 0
  return 100
}

export function isWaitBlockedByImport(dl: Download): boolean {
  return dl.organizeStatus === 'pending' && dl.prepStartedAt === null
}

// Percent of the fixed wait. The countdown starts when the import settles
// (prepStartedAt), not when the download finishes, so the wait bar fills only
// after the import bar is full. Older rows fall back to completedAt.
export function computeWaitPercent(
  dl: Download,
  delaySeconds: number,
  countdownEnabled: boolean,
  now = Date.now()
): number {
  if (!countdownEnabled) return 100
  if (delaySeconds <= 0) return 100
  // Falling back to completedAt while an import is running would start the
  // wait bar during the import, so it never appears to run before the files
  // reached the library.
  if (isWaitBlockedByImport(dl)) return 0

  const startedAt = dl.prepStartedAt ?? dl.completedAt
  if (startedAt === null || startedAt === '') return 0

  const elapsed = (now - new Date(startedAt).getTime()) / 1000
  const percent = Math.min(100, Math.max(0, (elapsed / delaySeconds) * 100))
  return Math.round(percent * 10) / 10
}

// Only one preparation phase runs at a time, so only it gets a bar. Settled
// phases (the finished download, a done/skipped import, an elapsed wait)
// render as nothing here - the status badge and the detail line already
// say they are finished. Returns null when no phase is active.
export type ActivePrepPhase = { kind: 'import' | 'wait'; percent: number }

export function getActivePrepPhase(
  dl: Download,
  countdownEnabled: boolean,
  delaySeconds: number,
  now = Date.now()
): ActivePrepPhase | null {
  if (dl.organizeStatus === 'pending') {
    return { kind: 'import', percent: computeImportPercent(dl) }
  }
  if (hasWaitPhase(countdownEnabled, delaySeconds) && !isWaitBlockedByImport(dl)) {
    return { kind: 'wait', percent: computeWaitPercent(dl, delaySeconds, countdownEnabled, now) }
  }
  return null
}
