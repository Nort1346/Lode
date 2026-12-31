// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest'
import { acquireScrollLock } from '../../../app/composables/useScrollLock'

afterEach(() => {
  document.documentElement.style.cssText = ''
  document.body.style.cssText = ''
})

describe('acquireScrollLock', () => {
  // The body lock is a class, not an inline style: Reka UI's useBodyScrollLock
  // snapshots document.body.style.overflow and restores it when a UModal
  // closes, so an inline 'hidden' set here would be restored as 'hidden'.
  it('hides page overflow while locked and restores the previous value', () => {
    document.body.style.overflow = 'auto'
    const release = acquireScrollLock()
    expect(document.body.classList.contains('scroll-locked')).toBe(true)
    expect(document.body.style.overflow).toBe('auto')
    expect(document.documentElement.style.overflow).toBe('hidden')
    release()
    expect(document.body.classList.contains('scroll-locked')).toBe(false)
    expect(document.body.style.overflow).toBe('auto')
    expect(document.documentElement.style.overflow).toBe('')
  })

  it('keeps the page locked until the last nested acquire is released', () => {
    const first = acquireScrollLock()
    const second = acquireScrollLock()
    first()
    expect(document.body.classList.contains('scroll-locked')).toBe(true)
    second()
    expect(document.body.classList.contains('scroll-locked')).toBe(false)
  })

  it('is idempotent for a single release handle', () => {
    const release = acquireScrollLock()
    release()
    release()
    expect(document.body.classList.contains('scroll-locked')).toBe(false)
    const again = acquireScrollLock()
    expect(document.body.classList.contains('scroll-locked')).toBe(true)
    again()
  })
})
