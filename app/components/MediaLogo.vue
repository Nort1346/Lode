<template>
  <div class="contents">
    <!-- Shine-swept placeholder while the logo loads, so the card never
         flashes an empty gap or the text title into the logo. -->
    <div
      v-if="isLoading"
      class="logo-shine rounded-full bg-gradient-to-r from-white/5 via-white/25 to-white/5 bg-[length:200%_100%] motion-reduce:animate-none"
      :class="loadingClass"
      aria-hidden="true"
    />
    <img
      v-else-if="resolvedUrl"
      :src="sizedUrl"
      :alt="alt"
      class="logo-in"
      :class="imgClass"
      loading="lazy"
    />
    <slot v-else-if="!isLoading" />
  </div>
</template>

<script setup lang="ts">
import type { Ref } from 'vue'

const props = withDefaults(
  defineProps<{
    type: 'movie' | 'tv'
    id: number
    alt: string
    // Server-provided logo (trending/recommendations payloads): shown
    // directly, no fetch. The fallback slot renders when no logo exists.
    logoUrl?: string | null
    // Deferred fetch (hover previews): the caller flips this on. Passed as a
    // plain boolean because templates unwrap refs before props arrive.
    enabled?: boolean
    imgClass?: string
    loadingClass?: string
  }>(),
  {
    logoUrl: undefined,
    enabled: undefined,
    imgClass: '',
    loadingClass: 'h-9 w-36 sm:h-11 sm:w-52 lg:h-14 lg:w-64'
  }
)

// Skip the fetch entirely when a logo already arrived with the payload.
const enabledRef: Ref<boolean> | undefined =
  props.enabled === undefined ? undefined : computed(() => props.enabled ?? true)
const { logoUrl: fetchedLogo, loading } = useMediaLogo(
  () => (props.logoUrl !== undefined && props.logoUrl !== null ? null : { type: props.type, id: props.id }),
  enabledRef
)

const resolvedUrl = computed(() => props.logoUrl ?? fetchedLogo.value)
const isLoading = computed(() => loading.value && resolvedUrl.value === null)

// TMDB image URLs are size-addressable; the logo is at most a few hundred
// pixels wide, so `original` is pure waste.
const sizedUrl = computed(() =>
  resolvedUrl.value === null ? null : resolvedUrl.value.replace('/original/', '/w500/')
)
</script>
