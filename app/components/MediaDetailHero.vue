<script setup lang="ts">
import type { HeroMeta } from '~/types/detail'

const props = defineProps<{
  type: 'movie' | 'tv'
  id: number
  title: string
  originalTitle: string
  overview: string
  posterUrl: string | null
  backdropUrl: string | null
  tagline: string
  status: string
  rating: number
  voteCount: number
  inLibrary: boolean
  imdbId: string | null
  trailerUrl: string | null
  meta: HeroMeta[]
  facts?: HeroMeta[]
  genres: Array<{ id: number; name: string }>
}>()

const { t } = useI18n()

const { logoUrl, loading: logoLoading } = useMediaLogo(() => ({ type: props.type, id: props.id }))

// Logo becomes visible only once its image has actually loaded, so a slow
// connection never flashes the text title into the logo (or the previous
// media's logo). The sr-only h1 always carries the full title.
const logoLoaded = ref(false)
const logoFailed = ref(false)

watch(logoUrl, (url) => {
  logoLoaded.value = false
  logoFailed.value = url === null
})

useHead({
  link: computed(() =>
    logoUrl.value !== null && !logoFailed.value ? [{ rel: 'preload', as: 'image', href: logoUrl.value }] : []
  )
})

const trailerOpen = ref(false)

// Full-title tooltip follows the cursor and sits just above it (logos are
// often abbreviations, so sighted users need the expansion too).
const tipVisible = ref(false)
const tipX = ref(0)
const tipY = ref(0)

function onLogoMove(e: MouseEvent) {
  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
  tipX.value = e.clientX - rect.left
  tipY.value = e.clientY - rect.top
  tipVisible.value = true
}

const heroRef = ref<HTMLElement | null>(null)
const stickyVisible = ref(false)

onMounted(() => {
  const onScroll = () => {
    const rect = heroRef.value?.getBoundingClientRect()
    stickyVisible.value = rect !== undefined && rect.bottom < 0
  }
  window.addEventListener('scroll', onScroll, { passive: true })
  onUnmounted(() => window.removeEventListener('scroll', onScroll))
})

function chipClass(tone: HeroMeta['tone']): string {
  if (tone === 'rating') return 'bg-amber-500 text-black font-bold shadow-md'
  if (tone === 'muted') return 'bg-black/40 text-white/80 ring-1 ring-white/30 backdrop-blur-md'
  return 'bg-black/40 text-white ring-1 ring-white/30 backdrop-blur-md'
}
</script>

<template>
  <header ref="heroRef" class="relative min-h-[480px] overflow-hidden rounded-2xl shadow-lg dark:shadow-black/40 sm:min-h-[540px] lg:min-h-[600px]">
    <img
      v-if="backdropUrl"
      :src="backdropUrl"
      alt=""
      aria-hidden="true"
      width="1920"
      height="1080"
      fetchpriority="high"
      decoding="async"
      class="absolute inset-0 h-full w-full object-cover"
    />
    <div class="absolute inset-0 bg-black/35" />
    <div class="absolute inset-0 bg-linear-to-t from-black/95 via-black/70 to-black/35" />
    <div class="absolute inset-0 bg-linear-to-r from-black/80 via-black/30 to-transparent" />

    <div v-reveal="'fade'" class="relative z-10 flex flex-col gap-6 p-5 sm:flex-row sm:items-center sm:gap-8 sm:p-8 lg:gap-10 lg:p-10">
      <div v-if="posterUrl" class="shrink-0">
        <img
          :src="posterUrl"
          :alt="title"
          width="256"
          height="384"
          class="mx-auto w-40 rounded-xl shadow-2xl ring-1 ring-white/20 sm:w-48 lg:mx-0 lg:w-64"
        />
      </div>

      <div class="min-w-0 flex-1">
        <h1 class="sr-only">{{ title }}</h1>
        <p v-if="tagline" class="mb-2 text-base font-medium text-white/90 italic drop-shadow-[0_1px_6px_rgba(0,0,0,0.9)] sm:text-lg">{{ tagline }}</p>

        <span
          v-if="logoUrl && !logoFailed"
          class="relative inline-block"
          @mousemove="onLogoMove"
          @mouseleave="tipVisible = false"
        >
          <img
            :src="logoUrl"
            :alt="title"
            class="mb-3 block h-auto w-auto max-h-14 max-w-full object-contain object-left drop-shadow-lg sm:max-h-16 lg:max-h-20 xl:max-h-24 2xl:max-h-28"
            :class="{ 'opacity-0': !logoLoaded, 'logo-in': logoLoaded }"
            loading="eager"
            decoding="async"
            @load="logoLoaded = true"
            @error="logoFailed = true"
          />
          <span
            role="tooltip"
            class="pointer-events-none absolute z-20 max-w-xs rounded-lg bg-black/90 px-3 py-1.5 text-xs font-medium whitespace-nowrap text-white shadow-lg transition-opacity duration-150"
            :style="{
              left: `${tipX}px`,
              top: `${tipY - 14}px`,
              transform: 'translate(-50%, -100%)',
              opacity: tipVisible ? 1 : 0
            }"
          >
            {{ title }}
          </span>
        </span>
        <div
          v-else-if="logoLoading && logoUrl === null"
          class="logo-shine mb-3 h-10 w-52 rounded-full bg-gradient-to-r from-white/5 via-white/25 to-white/5 bg-[length:200%_100%] motion-reduce:animate-none sm:h-12 sm:w-72 lg:h-14 lg:w-96"
          aria-hidden="true"
        />
        <p
          v-else
          class="mb-3 text-3xl leading-tight font-bold break-words text-white drop-shadow-lg sm:text-4xl lg:text-5xl"
        >
          {{ title }}
        </p>

        <p v-if="originalTitle !== title" class="mb-2 text-base text-white/60">{{ originalTitle }}</p>

        <div class="mt-4 flex flex-wrap items-center gap-2">
          <InLibraryBadge v-if="inLibrary" />
          <span
            v-for="item in meta"
            :key="item.text"
            class="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium"
            :class="chipClass(item.tone)"
          >
            <UIcon v-if="item.icon" :name="item.icon" class="size-3.5" />
            {{ item.text }}
          </span>
        </div>

        <div v-if="facts && facts.length > 0" class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-white/85 drop-shadow-[0_1px_6px_rgba(0,0,0,0.9)]">
          <span v-for="fact in facts" :key="fact.text" class="inline-flex items-center gap-1.5">
            <UIcon v-if="fact.icon" :name="fact.icon" class="size-3.5" />
            {{ fact.text }}
          </span>
        </div>

        <div class="mt-3 flex flex-wrap gap-2">
          <span
            v-for="genre in genres"
            :key="genre.id"
            class="rounded-full bg-black/40 px-3 py-1 text-xs font-medium text-white ring-1 ring-white/30 backdrop-blur-md"
          >
            {{ genre.name }}
          </span>
        </div>

        <p v-if="overview" class="mt-5 max-w-3xl leading-relaxed text-white drop-shadow-[0_1px_8px_rgba(0,0,0,0.9)]">{{ overview }}</p>

        <a
          v-if="imdbId"
          :href="`https://www.imdb.com/title/${imdbId}/`"
          target="_blank"
          rel="noopener noreferrer"
          class="mt-4 inline-flex items-center gap-1 text-sm text-white/60 transition-colors hover:text-amber-400"
        >
          <UIcon name="i-lucide-external-link" class="size-3.5" />
          IMDB: {{ imdbId }}
        </a>

        <div class="mt-5 flex flex-wrap items-center gap-3">
          <slot name="primary-actions" />
          <UButton
            v-if="trailerUrl"
            color="primary"
            variant="soft"
            icon="i-lucide-play"
            size="lg"
            class="font-semibold"
            @click="trailerOpen = true"
          >
            {{ t('detail.trailer') }}
          </UButton>
          <slot name="secondary-actions" />
        </div>
      </div>
    </div>
  </header>

  <div
    v-show="stickyVisible"
    class="fixed inset-x-0 top-0 z-40 hidden items-center gap-4 border-b border-zinc-200/70 bg-white/85 px-6 py-3 backdrop-blur-md lg:left-64 lg:flex dark:border-white/10 dark:bg-zinc-900/85"
  >
    <p class="min-w-0 flex-1 truncate text-sm font-semibold text-zinc-900 dark:text-white">{{ title }}</p>
    <WatchButton :tmdb-id="id" :in-library="inLibrary" />
  </div>

  <UModal
    v-model:open="trailerOpen"
    :title="title"
    :ui="{ content: 'w-[calc(100vw-2rem)] sm:w-[min(92vw,1100px)] 2xl:w-[min(92vw,1400px)] max-w-none' }"
  >
    <template #body>
      <div v-if="trailerUrl" class="aspect-video overflow-hidden rounded-xl bg-black">
        <iframe
          :src="trailerUrl"
          :title="`${title} - ${t('detail.trailer')}`"
          class="h-full w-full"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowfullscreen
        />
      </div>
    </template>
  </UModal>
</template>
