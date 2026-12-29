import type { WatchPlatform, WatchServer, WatchTarget } from '#shared/watch'
import type { WatchLaunchResult } from '~/types/watch'
import { findWebFallback, rankWatchTargets, resolveWatchUrl } from '#shared/watch'

const NATIVE_OPEN_TIMEOUT_MS = 1200

export function useWatchLauncher() {
  function isStandalonePwa(): boolean {
    if ('standalone' in navigator && navigator.standalone === true) return true
    return typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches
  }

  function openInBrowser(url: string): boolean {
    // Web clients always open in a new tab so Lode stays open. `noopener` would make
    // window.open() return null on success, so sever the opener explicitly instead.
    // Standalone PWAs on iOS need a real anchor click to hand off to Safari.
    if (isStandalonePwa()) {
      const link = document.createElement('a')
      link.href = url
      link.target = '_blank'
      link.rel = 'noopener noreferrer'
      link.hidden = true
      document.body.appendChild(link)
      link.click()
      link.remove()
      return true
    }
    const opened = window.open(url, '_blank')
    if (opened === null) return false
    opened.opener = null
    return true
  }

  // Custom URL schemes must be triggered from a real user gesture: WebKit and
  // Chrome block iframe navigation to `moonfin://`, `jellyfin://`, etc. A hidden
  // anchor clicked synchronously from the button handler works on iOS, Android
  // and desktop (where the OS may ask to confirm opening the app).
  function requestNative(url: string): Promise<boolean> {
    return new Promise((resolve) => {
      let settled = false
      const link = document.createElement('a')
      link.href = url
      link.rel = 'noopener noreferrer'
      link.hidden = true

      const cleanup = (): void => {
        document.removeEventListener('visibilitychange', onVisibilityChange)
        window.removeEventListener('blur', onAppOpened)
        window.removeEventListener('pagehide', onAppOpened)
        window.clearTimeout(timer)
        link.remove()
      }
      const finish = (opened: boolean): void => {
        if (settled) return
        settled = true
        cleanup()
        resolve(opened)
      }
      function onVisibilityChange(): void {
        if (document.visibilityState === 'hidden') finish(true)
      }
      function onAppOpened(): void {
        finish(true)
      }

      const timer = window.setTimeout(() => finish(false), NATIVE_OPEN_TIMEOUT_MS)
      document.addEventListener('visibilitychange', onVisibilityChange)
      window.addEventListener('blur', onAppOpened)
      window.addEventListener('pagehide', onAppOpened)
      document.body.appendChild(link)
      link.click()
    })
  }

  function pickWebTarget(webTargets: WatchTarget[], server: WatchServer | undefined): WatchTarget | undefined {
    if (server === undefined) return webTargets[0]
    return findWebFallback(webTargets, server) ?? webTargets[0]
  }

  // Probe only the highest-priority native target for the device: trying every
  // scheme in a row stacks OS confirmation dialogs and 1.2s timeouts on mobile
  // devices that have none of them installed. The dropdown offers all players.
  async function launchNativeThenWeb(
    nativeTargets: WatchTarget[],
    webTargets: WatchTarget[],
    platform: WatchPlatform
  ): Promise<WatchLaunchResult> {
    const nativeTarget = nativeTargets.find((target) => resolveWatchUrl(target, platform) !== null)
    if (nativeTarget !== undefined) {
      const url = resolveWatchUrl(nativeTarget, platform)
      if (url !== null && (await requestNative(url))) {
        return 'native'
      }
    }

    const webTarget = pickWebTarget(webTargets, (nativeTarget ?? nativeTargets[0])?.server)
    const webUrl = webTarget === undefined ? null : resolveWatchUrl(webTarget, platform)
    if (webUrl === null) return 'none'
    return openInBrowser(webUrl) ? 'web' : 'blocked'
  }

  async function launch(
    targets: WatchTarget[],
    platform: WatchPlatform,
    preferred?: WatchTarget
  ): Promise<WatchLaunchResult> {
    const ranked = rankWatchTargets(targets, platform)
    const webTargets = ranked.filter((target) => target.kind === 'web')

    if (preferred !== undefined) {
      if (preferred.kind === 'web') {
        const url = resolveWatchUrl(preferred, platform)
        if (url === null) return 'none'
        return openInBrowser(url) ? 'web' : 'blocked'
      }
      return launchNativeThenWeb([preferred], webTargets, platform)
    }

    return launchNativeThenWeb(
      ranked.filter((target) => target.kind === 'native'),
      webTargets,
      platform
    )
  }

  return { launch }
}
