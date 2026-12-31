import { describe, it, expect, vi, beforeEach } from 'vitest'
import { stubAdminAuth } from '../helpers'

const mockGetUserSession = vi.fn()
const mockGetSetting = vi.hoisted(() => vi.fn())

vi.mock('#server/utils/settings', () => ({
  getSetting: mockGetSetting
}))

vi.mock('#server/types/settings', () => ({
  SETTINGS: { BLOCK_DOWNLOADS_IN_LIBRARY: 'block_downloads_in_library' }
}))

import handler from '#server/api/admin/library-downloads.get'

describe('admin/library-downloads.get', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    stubAdminAuth(mockGetUserSession)
    mockGetSetting.mockReset()
  })

  const mockEvent = {} as never

  it('returns blockInLibrary=true for admin when enabled', async () => {
    mockGetUserSession.mockResolvedValue({ user: { id: 'a1', role: 'admin' } })
    mockGetSetting.mockResolvedValue('true')

    await expect(handler(mockEvent)).resolves.toEqual({ blockInLibrary: true })
  })

  it('returns blockInLibrary=false by default when no setting exists', async () => {
    mockGetUserSession.mockResolvedValue({ user: { id: 'a1', role: 'admin' } })
    mockGetSetting.mockResolvedValue(undefined)

    await expect(handler(mockEvent)).resolves.toEqual({ blockInLibrary: false })
  })

  it('throws 403 for non-admin', async () => {
    mockGetUserSession.mockResolvedValue({ user: { id: 'u1', role: 'user' } })

    await expect(handler(mockEvent)).rejects.toThrow('403: Forbidden')
  })
})
