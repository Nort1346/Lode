import { describe, it, expect, vi, beforeEach } from 'vitest'

const { mockUpdate } = vi.hoisted(() => ({
  mockUpdate: vi.fn()
}))

vi.mock('#server/repositories', () => ({
  getReposAsync: vi.fn(async () => ({ users: { update: mockUpdate } }))
}))

const mockGetUserSession = vi.fn()

vi.stubGlobal('getUserSession', mockGetUserSession)

import handler from '#server/api/user/watch-preference.put'

describe('user/watch-preference.put', () => {
  const event = {} as never

  beforeEach(() => {
    vi.clearAllMocks()
    mockGetUserSession.mockResolvedValue({ user: { id: 'u1', username: 'alice' } })
  })

  it('requires authentication', async () => {
    mockGetUserSession.mockResolvedValue({ user: null })
    vi.stubGlobal('readBody', vi.fn(async () => ({ target: 'moonfin' })))

    await expect(handler(event)).rejects.toThrow('401: Not authenticated')
  })

  it('rejects an unknown player', async () => {
    vi.stubGlobal('readBody', vi.fn(async () => ({ target: 'nonexistent' })))

    await expect(handler(event)).rejects.toThrow('400: Invalid watch preference')
    expect(mockUpdate).not.toHaveBeenCalled()
  })

  it('saves a chosen player for the signed-in user', async () => {
    vi.stubGlobal('readBody', vi.fn(async () => ({ target: 'jellyfin-web' })))

    await expect(handler(event)).resolves.toEqual({ preferredTarget: 'jellyfin-web' })
    expect(mockUpdate).toHaveBeenCalledWith('u1', { watchPreferredTarget: 'jellyfin-web' })
  })

  it('clears the override when auto is selected', async () => {
    vi.stubGlobal('readBody', vi.fn(async () => ({ target: 'auto' })))

    await expect(handler(event)).resolves.toEqual({ preferredTarget: 'auto' })
    expect(mockUpdate).toHaveBeenCalledWith('u1', { watchPreferredTarget: null })
  })
})
