<template>
  <section v-if="loading || items.length > 0" class="mb-5">
    <h2 class="text-lg font-semibold text-zinc-900 dark:text-white mb-1">
      {{ title }}
    </h2>

    <div v-if="loading" class="flex overflow-hidden py-4 pb-8">
      <div
        v-for="n in 6"
        :key="`skeleton-${n}`"
        class="w-[calc(100%/2.1)] flex-none pr-4 snap-start sm:w-[calc(100%/3.1)] md:w-[calc(100%/4.1)] xl:w-[calc(100%/5.1)] 2xl:w-[calc(100%/7.1)]"
      >
        <USkeleton class="aspect-2/3 w-full rounded-xl" />
        <USkeleton class="mt-2 h-4 w-3/4 rounded" />
        <USkeleton class="mt-1 h-3 w-1/2 rounded" />
      </div>
    </div>

    <div v-else class="group/carousel" :style="morph ? morphWidthStyle : undefined">
      <!-- Arrows anchor to this row-only wrapper, so they centre on the
           poster row itself instead of on the whole section (heading +
           titles included). -->
      <div class="relative">
        <button
          v-if="hasOverflow && !isAtStart"
          :aria-label="t('common.scrollLeft')"
          class="absolute top-1/2 left-0 z-30 -translate-y-1/2 flex size-11 items-center justify-center rounded-full bg-white/90 shadow-md pointer-events-none opacity-0 transition-[opacity,background-color] hover:bg-white focus-visible:pointer-events-auto focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 group-hover/carousel:pointer-events-auto group-hover/carousel:opacity-100 group-focus-within/carousel:pointer-events-auto group-focus-within/carousel:opacity-100 dark:bg-zinc-800/90 dark:hover:bg-zinc-800"
          @click="scroll(-1)"
        >
          <UIcon name="i-lucide-chevron-left" class="size-6 text-zinc-700 dark:text-zinc-300" />
        </button>

        <div
          ref="scrollRef"
          class="-mx-4 flex snap-x scroll-px-6 overflow-x-auto overflow-y-hidden px-6 py-4 scrollbar-hide"
          :class="morph ? 'snap-proximity' : 'snap-mandatory'"
        >
        <div
          v-for="item in items"
          :key="`${item.type}-${item.id}`"
          class="w-[calc(100%/2.1)] flex-none pr-4 snap-start sm:w-[calc(100%/3.1)] md:w-[calc(100%/4.1)] xl:w-[calc(100%/5.1)] 2xl:w-[calc(100%/7.1)]"
          :class="{
            'group/morph will-change-[width] transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none': morph
          }"
        >
          <MediaMorphCard
            v-if="morph"
            :id="item.id"
            :type="item.type"
            :title="item.title"
            :overview="item.overview"
            :poster-url="item.posterUrl"
            :backdrop-url="item.backdropUrl"
            :logo-url="item.logoUrl"
            :year="item.year"
            :rating="item.rating"
            :in-library="item.inLibrary"
            @click="$emit('itemClick', item)"
          />
          <MediaCard
            v-else
            :id="item.id"
            :type="item.type"
            :title="item.title"
            :overview="item.overview"
            :poster-url="item.posterUrl"
            :year="item.year"
            :rating="item.rating"
            :in-library="item.inLibrary"
            @click="$emit('itemClick', item)"
          />
        </div>
      </div>

        <button
          v-if="hasOverflow && !isAtEnd"
          :aria-label="t('common.scrollRight')"
          class="absolute top-1/2 right-0 z-30 -translate-y-1/2 flex size-11 items-center justify-center rounded-full bg-white/90 shadow-md pointer-events-none opacity-0 transition-[opacity,background-color] hover:bg-white focus-visible:pointer-events-auto focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 group-hover/carousel:pointer-events-auto group-hover/carousel:opacity-100 group-focus-within/carousel:pointer-events-auto group-focus-within/carousel:opacity-100 dark:bg-zinc-800/90 dark:hover:bg-zinc-800"
          @click="scroll(1)"
        >
          <UIcon name="i-lucide-chevron-right" class="size-6 text-zinc-700 dark:text-zinc-300" />
        </button>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import type { MediaCarouselItem } from '~/types/media'

const { t } = useI18n()

const props = defineProps<{
  title: string
  items: MediaCarouselItem[]
  loading?: boolean
  // Morph variant: the card widens in place (same height, neighbours shift
  // aside) into a backdrop preview with logo + overview on hover/focus.
  // Enabled on browse, home and detail recommendation carousels.
  morph?: boolean
}>()

defineEmits<{
  itemClick: [item: MediaCarouselItem]
}>()

const scrollRef = ref<HTMLElement | null>(null)
const { hasOverflow, isAtStart, isAtEnd, scroll } = useCarouselOverflow(scrollRef, {
  watchSource: () => props.items
})

// Morph width is derived from the actual resting slot pitch (one item
// wrapper, including its pr-4 gap) instead of viewport guesses, so the
// widened card is always the same number of slots wide at any resolution.
// Measured only from a non-hovered item, after any width transition settles.
// About two and a half resting slots: enough room for logo + overview,
// without swallowing three cards.
const MORPH_WIDTH_MULTIPLIER = 2.6
const morphWidth = ref(0)
const morphWidthStyle = computed<Record<string, string> | undefined>(() =>
  morphWidth.value > 0 ? { '--morph-w': `${morphWidth.value}px` } : undefined
)

let morphMeasureTimer: ReturnType<typeof setTimeout> | undefined
function measureMorphWidth() {
  const container = scrollRef.value
  if (container === null) return
  const resting = Array.from(container.children).find(
    (child): child is HTMLElement => child instanceof HTMLElement && !child.matches(':hover')
  )
  const slotWidth = resting?.clientWidth ?? 0
  if (slotWidth > 0) morphWidth.value = Math.round(slotWidth * MORPH_WIDTH_MULTIPLIER)
}

function scheduleMorphMeasure(delayMs: number) {
  clearTimeout(morphMeasureTimer)
  morphMeasureTimer = setTimeout(measureMorphWidth, delayMs)
}

let morphResizeObserver: ResizeObserver | null = null
onMounted(() => {
  measureMorphWidth()
  // Re-measure as soon as the container settles after a window resize;
  // measureMorphWidth itself only reads a non-hovered item.
  if (scrollRef.value !== null && typeof ResizeObserver !== 'undefined') {
    morphResizeObserver = new ResizeObserver(measureMorphWidth)
    morphResizeObserver.observe(scrollRef.value)
  }
})
watch(
  () => props.items,
  () => scheduleMorphMeasure(50)
)
onBeforeUnmount(() => {
  clearTimeout(morphMeasureTimer)
  morphResizeObserver?.disconnect()
})
</script>

<style scoped>
/* Morph items widen on hover/focus so neighbours shift with them. A plain
   group-hover width utility loses the cascade to the responsive fractional
   widths above, so the widening lives here with higher specificity. Only
   fine-pointer devices get it: on phones/tablets a tap should navigate
   straight away instead of stretching the card across the screen.
   --morph-w is measured from the resting slot pitch (see script), so the
   card is always the same number of slots wide at any resolution; the
   vw/vh caps keep it off the screen edges and off short viewports. */
@media (hover: hover) and (pointer: fine) and (min-width: 600px) {
  .group\/morph:hover,
  .group\/morph:focus-within {
    width: min(var(--morph-w, 560px), 92vw, 78vh, 840px);
  }
}

.scrollbar-hide {
  -ms-overflow-style: none;
  scrollbar-width: none;
}
.scrollbar-hide::-webkit-scrollbar {
  display: none;
}
</style>
