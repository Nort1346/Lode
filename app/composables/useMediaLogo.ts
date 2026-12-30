import type { Ref } from 'vue'

interface MediaLogoSource {
  type: 'movie' | 'tv'
  id: number
}

// Fetches the artwork logo for a media item through /api/browse/logo, which
// falls back locale -> English -> language-less server-side. The request id
// guard keeps a slow response from attaching the previous item's logo when
// navigating media -> media.
export function useMediaLogo(source: () => MediaLogoSource | null) {
  const { locale } = useI18n()
  const logoUrl: Ref<string | null> = ref(null)
  let requestId = 0

  async function load(): Promise<void> {
    const current = source()
    logoUrl.value = null
    if (current === null) return
    const id = ++requestId
    try {
      const data = await $fetch<{ logoUrl: string | null }>('/api/browse/logo', {
        query: { mediaType: current.type, id: current.id, locale: locale.value }
      })
      if (id !== requestId) return
      logoUrl.value = data.logoUrl
    } catch {
      if (id !== requestId) return
      logoUrl.value = null
    }
  }

  // Watch primitives only: source() returns a fresh object per call, which
  // would retrigger the watcher on every check and reset logoUrl forever.
  watch(
    () => [source()?.type, source()?.id, locale.value],
    () => void load(),
    { immediate: true }
  )

  return { logoUrl }
}
