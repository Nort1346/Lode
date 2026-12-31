import { describe, it, expect, vi, beforeEach } from 'vitest'
import { stubAdminAuth } from '../helpers'

const mockGetUserSession = vi.fn()
const mockPutSetting = vi.hoisted(() => vi.fn())
const mockLogActivity = vi.fn<(event: unknown, entry: { details: string }) => void>()
const mockReadBody = vi.fn()

vi.mock('#server/utils/settings', () => ({
  putSetting: mockPutSetting
}))

vi.mock('#server/types/settings', () => ({
  SETTINGS: { BLOCK_DOWNLOADS_IN_LIBRARY: 'block_downloads_in_library' }
}))

import handler from '#server/api/admin/library-downloads.put'

describe('admin/library-downloads.put', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    stubAdminAuth(mockGetUserSession)
    vi.stubGlobal('logActivity', mockLogActivity)
    vi.stubGlobal('readBody', mockReadBody)
    mockPutSetting.mockReset()
    mockLogActivity.mockReset()
    mockReadBody.mockReset()
  })

  const mockEvent = {} as never

  it('updates blockInLibrary setting', async () => {
    mockGetUserSession.mockResolvedValue({ user: { id: 'a1', role: 'admin', username: 'admin' } })
    mockReadBody.mockResolvedValue({ blockInLibrary: true })

    const result = await handler(mockEvent)
    expect(result).toEqual({ success: true })
    expect(mockPutSetting).toHaveBeenCalledWith('block_downloads_in_library', 'true')
  })

  it('stores false when disabling', async () => {
    mockGetUserSession.mockResolvedValue({ user: { id: 'a1', role: 'admin', username: 'admin' } })
    mockReadBody.mockResolvedValue({ blockInLibrary: false })

    await handler(mockEvent)
    expect(mockPutSetting).toHaveBeenCalledWith('block_downloads_in_library', 'false')
  })

  it('rejects a non-boolean value', async () => {
    mockGetUserSession.mockResolvedValue({ user: { id: 'a1', role: 'admin', username: 'admin' } })
    mockReadBody.mockResolvedValue({ blockInLibrary: 'false' })

    await expect(handler(mockEvent)).rejects.toThrow('400: blockInLibrary must be a boolean')
    expect(mockPutSetting).not.toHaveBeenCalled()
  })

  it('does nothing when blockInLibrary is omitted', async () => {
    mockGetUserSession.mockResolvedValue({ user: { id: 'a1', role: 'admin', username: 'admin' } })
    mockReadBody.mockResolvedValue({})

    const result = await handler(mockEvent)
    expect(result).toEqual({ success: true })
    expect(mockPutSetting).not.toHaveBeenCalled()
  })

  it('throws 403 for non-admin', async () => {
    mockGetUserSession.mockResolvedValue({ user: { id: 'u1', role: 'user' } })

    await expect(handler(mockEvent)).rejects.toThrow('403: Forbidden')
  })
})
