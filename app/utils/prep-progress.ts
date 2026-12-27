import type { Download } from '~/types/downloads'

export function hasImportPhase(dl: Download): boolean {
  return dl.organizeStatus !== 'skipped'
}

export function hasWaitPhase(countdownEnabled: boolean, delaySeconds: number): boolean {
  return countdownEnabled && delaySeconds > 0
}

// Percent of the library import phase. A live copy reports real bytes; a
// settled import ('done'), a clean 'skipped' (organization off or a non-media
// category) and a 'failed' import are done for the notification gate. A
// 'pending' row without a live entry (right after a restart, before the retry
// sweep) is still at zero.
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
  // wait bar during the import instead of after it settles.
  if (isWaitBlockedByImport(dl)) return 0

  const startedAt = dl.prepStartedAt ?? dl.completedAt
  if (startedAt === null || startedAt === '') return 0

  const elapsed = (now - new Date(startedAt).getTime()) / 1000
  const percent = Math.min(100, Math.max(0, (elapsed / delaySeconds) * 100))
  return Math.round(percent * 10) / 10
}
