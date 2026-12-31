import { onUnmounted, watch } from 'vue'

// Ref-counted page scroll lock, shared by every overlay (mobile sidebar,
// UModals, the download overlay). Module-level state is intentional: several
// independent callers can lock at once and the page unlocks only when the
// last one releases. `overflow: hidden` alone does not stop touch scrolling
// in installed PWAs, so a touchmove guard additionally blocks gestures that
// do not start inside a genuinely scrollable element.

let lockCount = 0
let saved: { htmlOverflow: string; htmlOverscroll: string; bodyOverscroll: string } | null = null
let touchGuard: ((e: TouchEvent) => void) | null = null

function isScrollable(el: Element): boolean {
  if (!(el instanceof HTMLElement)) return false
  const style = getComputedStyle(el)
  return (style.overflowY === 'auto' || style.overflowY === 'scroll') && el.scrollHeight > el.clientHeight
}

function handleTouchMove(e: TouchEvent) {
  const target = e.target
  if (!(target instanceof Node)) return
  let el: Element | null = target instanceof Element ? target : target.parentElement
  while (el !== null && el !== document.documentElement && el !== document.body) {
    if (isScrollable(el)) return
    el = el.parentElement
  }
  e.preventDefault()
}

export function acquireScrollLock(): () => void {
  if (typeof document === 'undefined') return () => {}
  if (lockCount === 0) {
    saved = {
      htmlOverflow: document.documentElement.style.overflow,
      htmlOverscroll: document.documentElement.style.overscrollBehavior,
      bodyOverscroll: document.body.style.overscrollBehavior
    }
    document.documentElement.style.overflow = 'hidden'
    document.documentElement.style.overscrollBehavior = 'none'
    // Body lock via a class, not an inline style: Reka UI's useBodyScrollLock
    // (behind every UModal) snapshots document.body.style.overflow when it
    // locks and restores it on close. If we set it inline first, it captures
    // 'hidden' and restores 'hidden' after the modal closes, leaving the page
    // unscrollable even though every lock was released.
    document.body.classList.add('scroll-locked')
    document.body.style.overscrollBehavior = 'none'
    touchGuard = handleTouchMove
    document.addEventListener('touchmove', touchGuard, { passive: false })
  }
  lockCount++
  let released = false
  return () => {
    if (released) return
    released = true
    lockCount = Math.max(0, lockCount - 1)
    if (lockCount > 0 || saved === null || typeof document === 'undefined') return
    document.documentElement.style.overflow = saved.htmlOverflow
    document.documentElement.style.overscrollBehavior = saved.htmlOverscroll
    document.body.classList.remove('scroll-locked')
    document.body.style.overscrollBehavior = saved.bodyOverscroll
    if (touchGuard !== null) {
      document.removeEventListener('touchmove', touchGuard)
      touchGuard = null
    }
    saved = null
  }
}

// Locks while `source()` is true; releases on unmount if still held.
export function useScrollLock(source: () => boolean) {
  let release: (() => void) | null = null
  watch(
    source,
    (open) => {
      if (open) {
        release ??= acquireScrollLock()
      } else if (release !== null) {
        release()
        release = null
      }
    },
    { immediate: true }
  )
  onUnmounted(() => {
    if (release !== null) {
      release()
      release = null
    }
  })
}
