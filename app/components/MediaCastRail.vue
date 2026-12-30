<script setup lang="ts">
import type { CastMember } from '~/types/browse'

const props = defineProps<{
  cast: CastMember[]
}>()

const { t } = useI18n()
const scrollRef = ref<HTMLElement | null>(null)
const { hasOverflow, isAtStart, isAtEnd, scroll } = useCarouselOverflow(scrollRef, {
  watchSource: () => props.cast
})
</script>

<template>
  <section v-if="cast.length > 0" class="relative mt-10" :aria-label="t('detail.cast')">
    <h2 class="mb-1 flex items-center gap-2 text-xl font-bold text-zinc-900 dark:text-white">
      <UIcon name="i-lucide-users" class="size-5" />
      {{ t('detail.cast') }}
    </h2>

    <div class="group/carousel relative">
      <button
        v-if="hasOverflow && !isAtStart"
        type="button"
        :aria-label="t('common.scrollLeft')"
        class="absolute top-1/2 left-0 z-30 -translate-y-[calc(50%+35px)] flex size-11 items-center justify-center rounded-full bg-white/90 shadow-md pointer-events-none opacity-0 transition-[opacity,background-color] hover:bg-white focus-visible:pointer-events-auto focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 group-hover/carousel:pointer-events-auto group-hover/carousel:opacity-100 group-focus-within/carousel:pointer-events-auto group-focus-within/carousel:opacity-100 dark:bg-zinc-800/90 dark:hover:bg-zinc-800"
        @click="scroll(-1)"
      >
        <UIcon name="i-lucide-chevron-left" class="size-6 text-zinc-700 dark:text-zinc-300" />
      </button>

      <div
        ref="scrollRef"
        class="flex snap-x snap-mandatory scroll-px-2 overflow-x-auto overflow-y-hidden px-2 py-4 pb-10 pt-4 scrollbar-hide"
      >
        <div
          v-for="member in cast"
          :key="member.id"
          class="w-[calc(100%/2.15)] flex-none snap-start me-[1.5%] sm:w-[calc(100%/3.2)] md:w-[calc(100%/4.35)] lg:w-[calc(100%/5.49)] xl:w-[calc(100%/6.68)] 2xl:w-[calc(100%/7.91)]"
        >
          <img
            v-if="member.profileUrl"
            :src="member.profileUrl"
            :alt="member.name"
            width="185"
            height="278"
            loading="lazy"
            decoding="async"
            class="aspect-[2/3] w-full rounded-xl object-cover ring-1 ring-zinc-200 dark:ring-white/10"
          />
          <div
            v-else
            class="flex aspect-[2/3] w-full items-center justify-center rounded-xl bg-zinc-200 text-zinc-400 dark:bg-white/5 dark:text-zinc-500"
            :aria-label="member.name"
          >
            <UIcon name="i-lucide-user" class="size-10" />
          </div>
          <p class="mt-2 truncate text-sm font-semibold text-zinc-900 dark:text-white">{{ member.name }}</p>
          <p class="truncate text-xs text-zinc-500 dark:text-zinc-400">{{ member.character }}</p>
        </div>
      </div>

      <button
        v-if="hasOverflow && !isAtEnd"
        type="button"
        :aria-label="t('common.scrollRight')"
        class="absolute top-1/2 right-0 z-30 -translate-y-[calc(50%+35px)] flex size-11 items-center justify-center rounded-full bg-white/90 shadow-md pointer-events-none opacity-0 transition-[opacity,background-color] hover:bg-white focus-visible:pointer-events-auto focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 group-hover/carousel:pointer-events-auto group-hover/carousel:opacity-100 group-focus-within/carousel:pointer-events-auto group-focus-within/carousel:opacity-100 dark:bg-zinc-800/90 dark:hover:bg-zinc-800"
        @click="scroll(1)"
      >
        <UIcon name="i-lucide-chevron-right" class="size-6 text-zinc-700 dark:text-zinc-300" />
      </button>
    </div>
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
</style>
