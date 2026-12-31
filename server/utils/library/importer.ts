import { copyFile, link, mkdir, open, readdir, rename, stat, statfs, unlink } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { dirname, join } from 'node:path'
import { createLogger } from '#server/utils/logger'
import type { MediaImportMethod, MediaImportMode, ImportSingleFileResult } from '#server/types/media-organize'

const log = createLogger('MediaImport')

// Sampling interval for the copy progress. Cheap (one stat per tick) and
// filesystem-agnostic: streaming through Node would be slower than the kernel
// copyFile on local disks and no faster on FUSE mounts.
const PROGRESS_POLL_MS = 400

export function isEexist(err: unknown): boolean {
  return err instanceof Error && 'code' in err && (err as NodeJS.ErrnoException).code === 'EEXIST'
}

// Error message with the Node errno code appended (`... (EIO)`), so retry
// logic can tell a transient mount/disk failure from a permanent one without
// depending on message wording.
export function errorWithCode(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err)
  if (err instanceof Error && 'code' in err) {
    const code = (err as NodeJS.ErrnoException).code
    if (typeof code === 'string' && code !== '') return `${msg} (${code})`
  }
  return msg
}

async function targetSize(target: string): Promise<number> {
  return (await stat(target)).size
}

export async function ensureDir(dir: string): Promise<void> {
  await mkdir(dir, { recursive: true })
}

// Hardlinking the fully written partial into place is exclusive and atomic:
// EEXIST if another import claimed the target, and no empty file is visible
// while the copy is still running. SMB/NFS/FUSE mounts reject hardlinks with
// a variety of codes (EXDEV, EPERM, ENOTSUP, even EIO), so any failure except
// EEXIST falls back to an exclusive reserve + rename.
async function commitCompleteFile(partial: string, target: string): Promise<void> {
  try {
    await link(partial, target)
  } catch (err) {
    if (isEexist(err)) throw err
    const msg = err instanceof Error ? err.message : String(err)
    log.warn(`exclusive hardlink unavailable (${msg}), using reserve+rename: ${target}`)
    const handle = await open(target, 'wx')
    await handle.close()
    try {
      await rename(partial, target)
    } catch (renameErr) {
      await unlink(target).catch(() => {})
      throw renameErr
    }
  }
}

// Best-effort pre-check so a full target disk fails fast with ENOSPC instead
// of copying a truncated .partial that then has to be retried. The disk check
// at download-add time cannot see space consumed since. A filesystem that
// cannot report stats (or a vanished source) falls through and lets the copy
// decide, so the check never breaks an import on its own.
async function assertEnoughFreeSpace(source: string, target: string): Promise<void> {
  let sourceSize: number
  try {
    sourceSize = (await stat(source)).size
  } catch {
    return
  }
  let info: Awaited<ReturnType<typeof statfs>>
  try {
    info = await statfs(dirname(target))
  } catch {
    return
  }
  if (info.bavail * info.bsize < sourceSize) {
    const err = new Error(`not enough free space on ${dirname(target)}: need ${sourceSize} bytes`) as NodeJS.ErrnoException
    err.code = 'ENOSPC'
    throw err
  }
}

// FUSE/rclone mounts answer unlink with transient I/O errors; retry briefly
// so a just-committed import does not leave its .partial behind. ENOENT means
// the file is already gone (e.g. renamed into place), which is success.
async function unlinkWithRetry(path: string): Promise<void> {
  const delays = [100, 300]
  for (let attempt = 0; attempt <= delays.length; attempt++) {
    try {
      await unlink(path)
      return
    } catch (err) {
      if (err instanceof Error && 'code' in err && (err as NodeJS.ErrnoException).code === 'ENOENT') return
      if (attempt < delays.length) await new Promise((resolve) => setTimeout(resolve, delays[attempt] ?? 0))
    }
  }
  log.warn(`failed to remove temporary file: ${path}`)
}

async function copyPartial(source: string, partial: string, onProgress?: (bytes: number) => void): Promise<void> {
  if (onProgress === undefined) {
    await copyFile(source, partial)
    return
  }

  // copyFile has no progress hooks, so the .partial file is sampled while the
  // kernel copies. The final size is reported once more in case the copy beat
  // the sampler.
  const stop = watchPartialSize(partial, onProgress)
  try {
    await copyFile(source, partial)
  } finally {
    stop()
  }
}

interface CopyIntoTargetOptions {
  onProgress?: (bytes: number) => void
  removeSource?: boolean
}

async function copyIntoTarget(source: string, target: string, options: CopyIntoTargetOptions = {}): Promise<void> {
  await assertEnoughFreeSpace(source, target)
  // A unique partial keeps overlapping imports of the same release from
  // stomping on each other's temp file before the exclusive commit.
  const partial = `${target}.partial-${randomUUID()}`
  try {
    await copyPartial(source, partial, options.onProgress)
    await commitCompleteFile(partial, target)
    if (options.onProgress !== undefined) {
      try {
        options.onProgress((await stat(target)).size)
      } catch {
        // The target disappeared (deleted by the user mid-import) - nothing to report.
      }
    }
    if (options.removeSource === true) {
      await unlink(source).catch((err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err)
        log.warn(`cleanup of move source failed: ${source}: ${msg}`)
      })
    }
  } finally {
    await unlinkWithRetry(partial)
  }
}

// `.partial-<uuid>` leftovers are normally removed by copyIntoTarget, but a
// mount that dies mid-import (or a failed unlink) can strand one next to the
// finished file. A partial is only deleted when it is clearly abandoned: the
// final target exists and the partial has not been written to for a while (a
// live copy keeps its mtime fresh), or it is orphaned for hours. Never throws.
const PARTIAL_SUFFIX = /\.partial-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const STALE_PARTIAL_WITH_FINAL_MS = 30_000
const STALE_PARTIAL_ORPHAN_MS = 2 * 60 * 60 * 1000

export async function cleanupStalePartials(dir: string): Promise<number> {
  let entries: string[]
  try {
    entries = await readdir(dir)
  } catch {
    return 0
  }
  let removed = 0
  for (const entry of entries) {
    const match = PARTIAL_SUFFIX.exec(entry)
    if (match === null) continue
    const partialPath = join(dir, entry)
    const finalPath = join(dir, entry.slice(0, match.index))
    let info
    try {
      info = await stat(partialPath)
    } catch {
      continue
    }
    const age = Date.now() - info.mtime.getTime()
    const finalExists = await stat(finalPath)
      .then((finalInfo) => finalInfo.isFile())
      .catch(() => false)
    if ((finalExists && age > STALE_PARTIAL_WITH_FINAL_MS) || age > STALE_PARTIAL_ORPHAN_MS) {
      try {
        await unlink(partialPath)
        removed++
      } catch {
        // Still held by a live import or a flaky mount; try again next time.
      }
    }
  }
  if (removed > 0) log.info(`removed ${removed} stale .partial file(s) from ${dir}`)
  return removed
}

function watchPartialSize(path: string, onProgress: (bytes: number) => void): () => void {
  let active = true
  let busy = false
  const tick = async (): Promise<void> => {
    if (!active || busy) return
    busy = true
    try {
      onProgress((await stat(path)).size)
    } catch {
      // .partial not written yet
    } finally {
      busy = false
    }
  }
  const timer = setInterval(() => {
    void tick()
  }, PROGRESS_POLL_MS)
  return () => {
    active = false
    clearInterval(timer)
  }
}

// Imports one finished file into the library. Hardlinks are zero-copy and keep
// the torrent seeding, so they are tried first in 'hardlink' mode; a
// cross-device staging/library split (or SFTP mounts) answers EXDEV and falls
// back to a plain copy. Copy/move go through a unique .partial temp file and an
// exclusive commit so Jellyfin never observes a half-written file and two
// imports of the same release cannot overwrite each other.
export async function importSingleFile(
  source: string,
  target: string,
  mode: MediaImportMode,
  onProgress?: (bytes: number) => void
): Promise<ImportSingleFileResult> {
  await ensureDir(dirname(target))

  if (mode === 'hardlink') {
    try {
      await link(source, target)
      // Zero-copy: no bytes were transferred.
      return { method: 'hardlink', bytes: 0 }
    } catch (err) {
      // EEXIST means the target raced into place and the caller reports a skip.
      // Every other failure (EXDEV across disks, EPERM/ENOTSUP on SMB/NFS,
      // EMLINK, ...) falls back to a copy so a filesystem that cannot hardlink
      // never fails the whole import.
      if (isEexist(err)) throw err
      const msg = err instanceof Error ? err.message : String(err)
      log.info(`hardlink unavailable (${msg}), falling back to copy: ${target}`)
      await copyIntoTarget(source, target, { onProgress })
      return { method: 'copy', bytes: await targetSize(target) }
    }
  }

  if (mode === 'move') {
    try {
      // Same filesystem: link publishes the complete file atomically, then the
      // staging copy is dropped. Cross-device and hardlink-hostile mounts fall
      // back to copy+delete.
      await link(source, target)
      await unlink(source).catch((err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err)
        log.warn(`cleanup of move source failed: ${source}: ${msg}`)
      })
      return { method: 'move', bytes: await targetSize(target) }
    } catch (err) {
      if (isEexist(err)) throw err
      const msg = err instanceof Error ? err.message : String(err)
      log.info(`move via hardlink unavailable (${msg}), falling back to copy+delete: ${target}`)
      await copyIntoTarget(source, target, { onProgress, removeSource: true })
      return { method: 'copy', bytes: await targetSize(target) }
    }
  }

  await copyIntoTarget(source, target, { onProgress })
  const method: MediaImportMethod = 'copy'
  return { method, bytes: await targetSize(target) }
}

// Optional *arr-style staging dir for qBittorrent. Only movies and series
// support one; returns null when it is not configured so the caller can report
// the download as failed instead of writing into the library.
export function resolveStagingDir(
  savePath: string,
  config: { downloadPathMovies: string; downloadPathSeries: string }
): string | null {
  if (savePath === 'series') {
    const dir = config.downloadPathSeries ?? ''
    return dir !== '' ? dir : null
  }
  if (savePath === 'movies') {
    const dir = config.downloadPathMovies ?? ''
    return dir !== '' ? dir : null
  }
  return null
}

export function resolveLibraryDir(
  savePath: string,
  config: { savePathMovies: string; savePathSeries: string }
): string {
  if (savePath === 'series') return config.savePathSeries
  return config.savePathMovies
}

export function buildAbsoluteTarget(libraryDir: string, relativePath: string): string {
  return join(libraryDir, relativePath)
}
