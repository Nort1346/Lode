// Test stand-in for `nitropack/runtime`: the real module pulls in Nitro
// virtual modules that only exist in a built app, so tests stub the
// `useRuntimeConfig` global instead (see test/utils/clients/jellyfin.test.ts).
export function useRuntimeConfig(): Record<string, unknown> {
  const globalFn = (globalThis as Record<string, unknown>).useRuntimeConfig
  if (typeof globalFn === 'function') {
    return (globalFn as () => Record<string, unknown>)()
  }
  return {}
}
