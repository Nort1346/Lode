import { describe, it, expect, vi, beforeEach } from 'vitest'

const mockGetSetting = vi.hoisted(() => vi.fn())

vi.mock('#server/utils/settings', () => ({
  getSetting: mockGetSetting
}))

vi.mock('#server/types/settings', () => ({
  SETTINGS: { BLOCK_DOWNLOADS_IN_LIBRARY: 'block_downloads_in_library' }
}))

import handler from '#server/api/library-downloads.get'

describe('library-downloads.get', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockGetSetting.mockReset()
  })

  const mockEvent = {} as never

  it('returns blockInLibrary=true when enabled', async () => {
    mockGetSetting.mockResolvedValue('true')

    await expect(handler(mockEvent)).resolves.toEqual({ blockInLibrary: true })
  })

  it('returns blockInLibrary=false by default when no setting exists', async () => {
    mockGetSetting.mockResolvedValue(undefined)

    await expect(handler(mockEvent)).resolves.toEqual({ blockInLibrary: false })
  })
})
