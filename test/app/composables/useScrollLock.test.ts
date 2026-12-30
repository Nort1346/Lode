// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest'
import { acquireScrollLock } from '../../../app/composables/useScrollLock'

afterEach(() => {
  document.documentElement.style.cssText = ''
  document.body.style.cssText = ''
})

describe('acquireScrollLock', () => {
  it('hides page overflow while locked and restores the previous value', () => {
    document.body.style.overflow = 'auto'
    const release = acquireScrollLock()
    expect(document.body.style.overflow).toBe('hidden')
    expect(document.documentElement.style.overflow).toBe('hidden')
    release()
    expect(document.body.style.overflow).toBe('auto')
    expect(document.documentElement.style.overflow).toBe('')
  })

  it('keeps the page locked until the last nested acquire is released', () => {
    const first = acquireScrollLock()
    const second = acquireScrollLock()
    first()
    expect(document.body.style.overflow).toBe('hidden')
    second()
    expect(document.body.style.overflow).toBe('')
  })

  it('is idempotent for a single release handle', () => {
    const release = acquireScrollLock()
    release()
    release()
    expect(document.body.style.overflow).toBe('')
    const again = acquireScrollLock()
    expect(document.body.style.overflow).toBe('hidden')
    again()
  })
})
