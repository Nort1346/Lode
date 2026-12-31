<script setup lang="ts">
import type { MediaCarouselItem } from '~/types/media'

const props = withDefaults(
  defineProps<{
    items: MediaCarouselItem[]
    loading?: boolean
  }>(),
  { loading: false }
)

const { t } = useI18n()
const { goToItem } = useGoToItem()

const scrollRef = ref<HTMLElement | null>(null)
const { hasOverflow, isAtStart, isAtEnd, scroll } = useCarouselOverflow(scrollRef, {
  watchSource: () => props.items
})

// Tiles and the featured card navigate straight to the media page; only
// "Surprise me" swaps which item is featured.
const featuredId = ref<string | null>(null)

const featured = computed<MediaCarouselItem | null>(() => {
  if (props.items.length === 0) return null
  const picked = props.items.find((i) => `${i.type}-${i.id}` === featuredId.value)
  return picked ?? props.items[0] ?? null
})

function surprise() {
  if (props.items.length <= 1) return
  let next = featured.value
  while (next !== null && `${next.type}-${next.id}` === `${featured.value?.type}-${featured.value?.id}`) {
    next = props.items[Math.floor(Math.random() * props.items.length)] ?? null
  }
  if (next !== null) featuredId.value = `${next.type}-${next.id}`
}

watch(
  () => props.items,
  (items) => {
    if (featuredId.value !== null && !items.some((i) => `${i.type}-${i.id}` === featuredId.value)) {
      featuredId.value = null
    }
  }
)
</script>

<template>
  <section v-if="loading || featured" class="my-8">
    <div class="mb-3 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 class="flex items-center gap-2 text-lg font-semibold text-zinc-900 dark:text-white">
          <UIcon name="i-lucide-library" class="size-5 text-amber-500" />
          {{ t('browse.showcaseTitle') }}
        </h2>
        <p class="mt-0.5 text-sm text-zinc-500 dark:text-zinc-400">{{ t('browse.showcaseHint') }}</p>
      </div>
      <UButton
        v-if="featured"
        icon="i-lucide-dices"
        :label="t('browse.surpriseMe')"
        size="md"
        class="ml-auto shrink-0 font-extrabold shadow-lg shadow-amber-500/20"
        @click="surprise"
      />
    </div>

    <div v-if="loading && !featured" class="space-y-4">
      <USkeleton class="h-[340px] w-full rounded-2xl sm:h-[440px] lg:h-[520px] xl:h-[600px] 2xl:h-[680px]" />
      <div class="flex overflow-hidden px-1">
        <USkeleton
          v-for="n in 5"
          :key="`shelf-skeleton-${n}`"
          class="aspect-video w-[calc(100%/1.08)] shrink-0 rounded-xl me-[1.5%] sm:w-[calc(100%/2.15)] md:w-[calc(100%/3.2)] xl:w-[calc(100%/4.35)]"
        />
      </div>
    </div>

    <template v-else-if="featured">
      <!-- Only the featured card remounts on a pick/surprise: the shelf below
           stays mounted, so its images never flash on a selection change. -->
      <div :key="`${featured.type}-${featured.id}`" class="showcase-enter">
        <div
          class="group relative h-[340px] w-full cursor-pointer overflow-hidden rounded-2xl shadow-lg dark:shadow-black/40 sm:h-[440px] lg:h-[520px] xl:h-[600px] 2xl:h-[680px]"
          role="link"
          :aria-label="featured.title"
          @click="goToItem(featured)"
        >
        <img
          v-if="featured.backdropUrl || featured.posterUrl"
          :src="featured.backdropUrl || featured.posterUrl"
          :alt="featured.title"
          width="1280"
          height="720"
          loading="eager"
          fetchpriority="high"
          decoding="async"
          class="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
        />
        <div class="absolute inset-0 bg-linear-to-t from-black/90 via-black/35 to-transparent" />
        <div class="absolute inset-0 bg-linear-to-r from-black/50 to-transparent" />

        <span
          class="absolute top-4 left-4 flex items-center gap-1.5 rounded-full bg-black/50 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur-sm"
        >
          <UIcon name="i-lucide-sparkles" class="size-3.5 text-amber-400" />
          {{ t('browse.showcaseFeatured') }}
        </span>

        <div class="absolute inset-x-0 bottom-0 p-5 sm:p-7 xl:p-9">
          <div class="mb-2 flex flex-wrap items-center gap-2">
            <span
              class="flex items-center rounded-md px-2 py-0.5 text-xs font-semibold backdrop-blur-sm"
              :class="featured.type === 'movie' ? 'bg-blue-500/80 text-white' : 'bg-purple-500/80 text-white'"
            >
              {{ featured.type === 'movie' ? t('mediaCard.movie') : t('mediaCard.tv') }}
            </span>
            <span
              v-if="featured.rating > 0"
              class="flex items-center gap-1 rounded-md bg-amber-500/90 px-2 py-0.5 text-xs font-bold text-black backdrop-blur-sm"
            >
              <UIcon name="i-lucide-star" class="size-3" />
              {{ featured.rating.toFixed(1) }}
            </span>
            <span
              v-if="featured.inLibrary"
              class="flex items-center gap-1 rounded-md bg-green-500/80 px-2 py-0.5 text-xs font-semibold text-white backdrop-blur-sm"
            >
              <UIcon name="i-lucide-check" class="size-3" />
              {{ t('browse.inLibrary') }}
            </span>
            <span v-if="featured.year" class="text-sm text-white/60">{{ featured.year }}</span>
          </div>
          <img
            v-if="featured.logoUrl"
            :src="featured.logoUrl"
            :alt="featured.title"
            class="logo-in mb-2 block h-auto w-auto max-h-14 max-w-full object-contain object-left drop-shadow-lg sm:max-h-20 xl:max-h-32 2xl:max-h-36"
            loading="eager"
            decoding="async"
          />
          <h3 v-else class="mb-2 text-2xl font-bold text-white sm:text-3xl xl:text-4xl">{{ featured.title }}</h3>
          <p v-if="featured.overview" class="mb-4 line-clamp-2 max-w-2xl text-sm text-white/70 sm:text-base xl:max-w-3xl">
            {{ featured.overview }}
          </p>
          <UButton
            :label="t('browse.spotlightCTA')"
            icon="i-lucide-play"
            size="lg"
            class="font-extrabold"
            @click.stop="goToItem(featured)"
          />
        </div>
        </div>
      </div>

      <div class="group/carousel relative">
        <button
          v-if="hasOverflow && !isAtStart"
          type="button"
          :aria-label="t('common.scrollLeft')"
          class="absolute top-1/2 left-0 z-30 -translate-y-[calc(50%+12px)] flex size-11 items-center justify-center rounded-full bg-white/90 shadow-md pointer-events-none opacity-0 transition-[opacity,background-color] hover:bg-white focus-visible:pointer-events-auto focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 group-hover/carousel:pointer-events-auto group-hover/carousel:opacity-100 group-focus-within/carousel:pointer-events-auto group-focus-within/carousel:opacity-100 dark:bg-zinc-800/90 dark:hover:bg-zinc-800"
          @click="scroll(-1)"
        >
          <UIcon name="i-lucide-chevron-left" class="size-6 text-zinc-700 dark:text-zinc-300" />
        </button>

        <div
          ref="scrollRef"
          class="flex snap-x snap-mandatory scroll-px-1 overflow-x-auto overflow-y-hidden px-1 py-4 pb-10 pt-4 scrollbar-hide"
          :aria-label="t('browse.showcaseTitle')"
        >
          <button
            v-for="item in items"
            :key="`${item.type}-${item.id}`"
            type="button"
            :aria-label="item.title"
            class="group relative aspect-video w-[calc(100%/1.08)] flex-none snap-start overflow-hidden rounded-xl bg-zinc-200 text-left me-[1.5%] ring-2 ring-transparent transition-[width,margin,opacity,box-shadow] duration-500 ease-out focus-visible:outline-none focus-visible:ring-amber-500 dark:bg-white/5 sm:w-[calc(100%/2.15)] md:w-[calc(100%/3.2)] xl:w-[calc(100%/4.35)]"
            :class="`${item.type}-${item.id}` === `${featured.type}-${featured.id}` ? 'pointer-events-none opacity-0' : ''"
            :style="`${item.type}-${item.id}` === `${featured.type}-${featured.id}` ? { width: '0px', marginInlineEnd: '0px' } : undefined"
            @click="goToItem(item)"
          >
            <img
              v-if="item.backdropUrl || item.posterUrl"
              :src="item.backdropUrl || item.posterUrl"
              :alt="item.title"
              width="640"
              height="360"
              loading="lazy"
              class="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-110 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
            />
            <div class="absolute inset-0 bg-linear-to-t from-black/85 via-black/20 to-transparent" />
            <span
              v-if="item.rating > 0"
              class="absolute top-2 right-2 flex items-center gap-1 rounded-md bg-amber-500/90 px-1.5 py-0.5 text-[11px] font-bold text-black backdrop-blur-sm"
            >
              <UIcon name="i-lucide-star" class="size-3" />
              {{ item.rating.toFixed(1) }}
            </span>
            <span
              v-if="item.inLibrary"
              class="absolute top-2 left-2 flex size-5 items-center justify-center rounded-full bg-green-500 text-white"
              :aria-label="t('browse.inLibrary')"
            >
              <UIcon name="i-lucide-check" class="size-3" />
            </span>
            <span class="absolute inset-x-0 bottom-0 p-2.5">
              <img
                v-if="item.logoUrl"
                :src="item.logoUrl"
                :alt="item.title"
                loading="lazy"
                decoding="async"
                class="logo-in block h-auto w-auto max-h-10 max-w-full object-contain object-left drop-shadow-lg sm:max-h-12 xl:max-h-14"
              />
              <template v-else>
                <span class="block truncate text-sm font-semibold text-white">{{ item.title }}</span>
                <span class="text-xs text-white/60">
                  {{ item.type === 'movie' ? t('mediaCard.movie') : t('mediaCard.tv') }}
                  <template v-if="item.year"> · {{ item.year }}</template>
                </span>
              </template>
            </span>
          </button>
        </div>

        <button
          v-if="hasOverflow && !isAtEnd"
          type="button"
          :aria-label="t('common.scrollRight')"
          class="absolute top-1/2 right-0 z-30 -translate-y-[calc(50%+12px)] flex size-11 items-center justify-center rounded-full bg-white/90 shadow-md pointer-events-none opacity-0 transition-[opacity,background-color] hover:bg-white focus-visible:pointer-events-auto focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 group-hover/carousel:pointer-events-auto group-hover/carousel:opacity-100 group-focus-within/carousel:pointer-events-auto group-focus-within/carousel:opacity-100 dark:bg-zinc-800/90 dark:hover:bg-zinc-800"
          @click="scroll(1)"
        >
          <UIcon name="i-lucide-chevron-right" class="size-6 text-zinc-700 dark:text-zinc-300" />
        </button>
      </div>
    </template>
  </section>
</template>

<style scoped>
.scrollbar-hide {
  -ms-overflow-style: none;
  scrollbar-width: none;
}
.scrollbar-hide::-webkit-scrollbar {
  display: none;
}

.showcase-enter {
  animation: showcase-in 0.5s cubic-bezier(0.22, 1, 0.36, 1);
}

@keyframes showcase-in {
  from {
    opacity: 0;
    transform: translateY(12px) scale(0.995);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

@media (prefers-reduced-motion: reduce) {
  .showcase-enter {
    animation: none;
  }
}
</style>
