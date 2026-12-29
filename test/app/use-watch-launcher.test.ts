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
    const result = await launch(targets, 'android')

    expect(clicked).toEqual(['moonfin://item?id=abc-123'])
    expect(result).toBe('native')
    expect(open).not.toHaveBeenCalled()
    expect(assign).not.toHaveBeenCalled()
    expect(document.querySelector('a')).toBeNull()
  })

  it('falls back to the web client in a new tab when the app does not open', async () => {
    vi.useFakeTimers()
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    const openedTab = { opener: window } as unknown as Window
    const open = vi.spyOn(window, 'open').mockReturnValue(openedTab)
    const assign = vi.spyOn(window.location, 'assign').mockImplementation(() => {})

    const { launch } = useWatchLauncher()
    const promise = launch(targets, 'ios')
    await vi.advanceTimersByTimeAsync(1300)
    const result = await promise

    expect(result).toBe('web')
    expect(open).toHaveBeenCalledWith('https://jellyfin.example.com/web/index.html#!/details?id=abc-123', '_blank')
    expect(openedTab.opener).toBeNull()
    expect(assign).not.toHaveBeenCalled()
    vi.useRealTimers()
  })

  it('opens a manually selected web target directly', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click')
    const open = vi.spyOn(window, 'open').mockReturnValue({} as Window)
    const selected = targets.find((target) => target.id === 'plex-web')

    const { launch } = useWatchLauncher()
    const result = await launch(targets, 'windows', selected)

    expect(result).toBe('web')
    expect(click).not.toHaveBeenCalled()
    expect(open).toHaveBeenCalledWith('https://app.plex.tv/desktop#!/server/m1/details?key=42', '_blank')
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
    const result = await promise

    expect(result).toBe('web')
    expect(open).toHaveBeenCalledWith('https://emby.example.com/web/index.html#!/item?id=77&serverId=s2', '_blank')
    vi.useRealTimers()
  })

  it('never navigates the current tab when the popup is blocked', async () => {
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    vi.spyOn(window, 'open').mockReturnValue(null)
    const assign = vi.spyOn(window.location, 'assign').mockImplementation(() => {})

    const { launch } = useWatchLauncher()
    const result = await launch(targets, 'windows', targets[2])

    expect(result).toBe('blocked')
    expect(assign).not.toHaveBeenCalled()
  })

  it('hands web targets to Safari via an anchor in a standalone PWA', async () => {
    const clicked: string[] = []
    vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: true } as MediaQueryList)
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicked.push(`${this.target} ${this.rel} ${this.href}`)
    })
    const open = vi.spyOn(window, 'open').mockReturnValue(null)
    const assign = vi.spyOn(window.location, 'assign').mockImplementation(() => {})

    const { launch } = useWatchLauncher()
    const result = await launch(targets, 'ios', targets[2])

    expect(result).toBe('web')
    expect(clicked).toEqual([
      '_blank noopener noreferrer https://jellyfin.example.com/web/index.html#!/details?id=abc-123'
    ])
    expect(open).not.toHaveBeenCalled()
    expect(assign).not.toHaveBeenCalled()
    expect(document.querySelector('a')).toBeNull()
  })

  it('launches a preferred native player instead of the default top app', async () => {
    const clicked: string[] = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicked.push(this.href)
      window.dispatchEvent(new Event('blur'))
    })
    const infuse: WatchTarget = {
      id: 'infuse',
      server: 'jellyfin',
      kind: 'native',
      platforms: ['ios', 'macos'],
      urls: { ios: 'infuse://movie/123', macos: 'infuse://movie/123' }
    }

    const { launch } = useWatchLauncher()
    const result = await launch([...targets, infuse], 'ios', infuse)

    expect(clicked).toEqual(['infuse://movie/123'])
    expect(result).toBe('native')
  })
})
