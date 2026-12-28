import { describe, it, expect, vi, beforeEach } from 'vitest'

const { mockFindById, mockGetSetting } = vi.hoisted(() => ({
  mockFindById: vi.fn(),
  mockGetSetting: vi.fn()
}))

vi.mock('#server/repositories', () => ({
  getReposAsync: vi.fn(async () => ({ users: { findById: mockFindById } }))
}))

vi.mock('#server/utils/settings', () => ({
  getSetting: mockGetSetting
}))

import { resolveWatchPreference } from '#server/utils/watch-preference'

describe('resolveWatchPreference', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockFindById.mockResolvedValue(undefined)
    mockGetSetting.mockResolvedValue(undefined)
  })

  it('prefers the user choice over the admin default', async () => {
    mockFindById.mockResolvedValue({ watchPreferredTarget: 'jellyfin-web' })
    mockGetSetting.mockResolvedValue('moonfin')

    await expect(resolveWatchPreference('u1')).resolves.toBe('jellyfin-web')
    expect(mockGetSetting).not.toHaveBeenCalled()
  })

  it('uses the admin default when the user has no preference', async () => {
    mockFindById.mockResolvedValue({ watchPreferredTarget: null })
    mockGetSetting.mockResolvedValue('findroid')

    await expect(resolveWatchPreference('u1')).resolves.toBe('findroid')
    expect(mockGetSetting).toHaveBeenCalledWith('watch_default_player')
  })

  it('falls back to auto for an invalid stored value', async () => {
    mockFindById.mockResolvedValue({ watchPreferredTarget: 'unknown' })
    mockGetSetting.mockResolvedValue('invalid')

    await expect(resolveWatchPreference('u1')).resolves.toBe('auto')
  })
})
