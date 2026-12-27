// @vitest-environment happy-dom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { useWatchLauncher } from '~/composables/useWatchLauncher'
import type { WatchTarget } from '#shared/watch'

const targets: WatchTarget[] = [
  { id: 'moonfin', server: 'jellyfin', kind: 'native', url: 'moonfin://item?id=abc-123' },
  { id: 'findroid', server: 'jellyfin', kind: 'native', url: 'jellyfin://item/abc-123' },
  {
    id: 'jellyfin-web',
    server: 'jellyfin',
    kind: 'web',
    url: 'https://jellyfin.example.com/web/index.html#!/details?id=abc-123'
  },
  { id: 'plex-web', server: 'plex', kind: 'web', url: 'https://app.plex.tv/desktop#!/server/m1/details?key=42' }
]

afterEach(() => {
  vi.restoreAllMocks()
  document.body.innerHTML = ''
})

describe('useWatchLauncher', () => {
  it('clicks a user-gesture anchor for the top native app and stops on app open', async () => {
    const clicked: string[] = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicked.push(this.href)
      window.dispatchEvent(new Event('blur'))
    })
    const open = vi.spyOn(window, 'open').mockReturnValue(null)
    const assign = vi.spyOn(window.location, 'assign').mockImplementation(() => {})

    const { launch } = useWatchLauncher()
    const opened = await launch(targets, 'android')

    expect(clicked).toEqual(['moonfin://item?id=abc-123'])
    expect(opened).toBe(true)
    expect(open).not.toHaveBeenCalled()
    expect(assign).not.toHaveBeenCalled()
    expect(document.querySelector('a')).toBeNull()
  })

  it('falls back to the web client of the same native server when the app does not open', async () => {
    vi.useFakeTimers()
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    const open = vi.spyOn(window, 'open').mockReturnValue({} as Window)

    const { launch } = useWatchLauncher()
    const promise = launch(targets, 'ios')
    await vi.advanceTimersByTimeAsync(1300)
    const opened = await promise

    expect(opened).toBe(false)
    expect(open).toHaveBeenCalledWith(
      'https://jellyfin.example.com/web/index.html#!/details?id=abc-123',
      '_blank',
      'noopener,noreferrer'
    )
    vi.useRealTimers()
  })

  it('opens a manually selected web target directly', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click')
    const open = vi.spyOn(window, 'open').mockReturnValue({} as Window)
    const selected = targets.find((target) => target.id === 'plex-web')

    const { launch } = useWatchLauncher()
    const opened = await launch(targets, 'windows', selected)

    expect(opened).toBe(false)
    expect(click).not.toHaveBeenCalled()
    expect(open).toHaveBeenCalledWith(
      'https://app.plex.tv/desktop#!/server/m1/details?key=42',
      '_blank',
      'noopener,noreferrer'
    )
  })

  it('uses the preferred native server web fallback when that app is unavailable on the platform', async () => {
    vi.useFakeTimers()
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    const open = vi.spyOn(window, 'open').mockReturnValue({} as Window)
    const embyNative: WatchTarget = {
      id: 'emby',
      server: 'emby',
      kind: 'native',
      urls: { ios: 'emby://items?serverId=s2&itemId=77' }
    }
    const embyWeb: WatchTarget = {
      id: 'emby-web',
      server: 'emby',
      kind: 'web',
      url: 'https://emby.example.com/web/index.html#!/item?id=77&serverId=s2'
    }

    const { launch } = useWatchLauncher()
    const promise = launch([...targets, embyNative, embyWeb], 'macos', embyNative)
    await vi.advanceTimersByTimeAsync(1300)
    await promise

    expect(open).toHaveBeenCalledWith(
      'https://emby.example.com/web/index.html#!/item?id=77&serverId=s2',
      '_blank',
      'noopener,noreferrer'
    )
    vi.useRealTimers()
  })
})
