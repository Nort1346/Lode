import type { Directive } from 'vue'

// Same-row FLIP glide for grid lists. Vue's built-in TransitionGroup -move
// slides every repositioned card diagonally across rows through its
// neighbours, which looks chaotic on a full grid. Here only cards whose row
// did not change glide horizontally; row changes snap into place. Entering
// and leaving cards are left to their enter/leave transitions.

interface Rect {
  left: number
  top: number
}

interface Pending {
  handler: () => void
  active: boolean
}

const previous = new WeakMap<HTMLElement, Map<string, Rect>>()
const pending = new WeakMap<HTMLElement, Map<string, Pending>>()

function record(el: HTMLElement): Map<string, Rect> {
  const map = new Map<string, Rect>()
  for (const child of el.children) {
    if (!(child instanceof HTMLElement)) continue
    const key = child.dataset.flipKey
    if (key === undefined || key === '') continue
    const rect = child.getBoundingClientRect()
    map.set(key, { left: rect.left, top: rect.top })
  }
  return map
}

function cancelPending(el: HTMLElement, key: string): void {
  const entry = pending.get(el)?.get(key)
  if (entry === undefined) return
  entry.active = false
  Array.from(el.children)
    .filter((child): child is HTMLElement => child instanceof HTMLElement && child.dataset.flipKey === key)
    .forEach((child: HTMLElement) => child.removeEventListener('transitionend', entry.handler))
  pending.get(el)?.delete(key)
}

export const vFlip: Directive<HTMLElement> = {
  beforeUpdate(el) {
    previous.set(el, record(el))
  },

  updated(el) {
    const next = record(el)
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      previous.set(el, next)
      return
    }
    const prev = previous.get(el) ?? new Map<string, Rect>()
    for (const child of el.children) {
      if (!(child instanceof HTMLElement)) continue
      const key = child.dataset.flipKey
      if (key === undefined || key === '') continue
      const old = prev.get(key)
      if (old === undefined) continue
      // Entering/leaving cards animate via their own enter/leave classes.
      if (child.classList.contains('card-list-enter-active') || child.classList.contains('card-list-leave-active')) {
        continue
      }
      const current = next.get(key)
      if (current === undefined) continue
      // Different row: snap into place instead of sliding diagonally.
      if (Math.abs(old.top - current.top) > 1) continue
      const dx = old.left - current.left
      if (dx === 0) continue

      cancelPending(el, key)
      child.style.transition = 'none'
      child.style.willChange = 'transform'
      child.style.transform = `translate(${dx}px, 0)`
      void child.offsetHeight
      child.style.transition = 'transform 0.25s cubic-bezier(0.22, 1, 0.36, 1)'
      child.style.transform = ''

      const entry: Pending = { active: true, handler: () => {} }
      entry.handler = () => {
        if (!entry.active) return
        entry.active = false
        child.style.transition = ''
        child.style.willChange = ''
        pending.get(el)?.delete(key)
      }
      child.addEventListener('transitionend', entry.handler, { once: true })
      if (!pending.has(el)) pending.set(el, new Map())
      pending.get(el)?.set(key, entry)
    }
    previous.set(el, next)
  },

  unmounted(el) {
    previous.delete(el)
    pending.get(el)?.forEach((_entry, key) => cancelPending(el, key))
    pending.delete(el)
  }
}
