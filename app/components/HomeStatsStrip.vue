<script setup lang="ts">
defineProps<{
  stats: { activeTorrents: number; downloadsToday: number; completedToday: number }
  isAdmin?: boolean
  activeTorrentLimit?: number
  dailyDownloadLimit?: number
  maxTorrentSizeGb?: number
}>()

const emit = defineEmits<{
  scrollActive: []
  goDownloads: []
}>()

const { t } = useI18n()
</script>

<template>
  <!-- Mobile: first stat spans the full width as a hero row, the other two
       sit side by side below. sm+: the familiar single 3-column card. -->
  <div
    class="mt-6 mb-8 grid grid-cols-2 overflow-hidden rounded-2xl border border-zinc-200/80 bg-white shadow-xl shadow-black/5 dark:border-white/10 dark:bg-zinc-900 sm:mb-10 sm:grid-cols-3"
  >
    <button
      type="button"
      class="col-span-2 flex min-h-[76px] items-center gap-3 border-b border-zinc-200/80 bg-gradient-to-br from-amber-500/10 via-white to-white p-4 text-left transition-colors duration-150 hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-500 active:bg-zinc-100 sm:col-span-1 sm:min-h-0 sm:flex-col sm:items-stretch sm:gap-1 sm:border-r sm:border-b-0 sm:from-transparent sm:via-transparent sm:to-transparent sm:p-5 dark:border-white/10 dark:from-amber-500/15 dark:via-zinc-900 dark:to-zinc-900 dark:hover:bg-white/5 dark:active:bg-white/10 dark:sm:from-transparent dark:sm:via-transparent dark:sm:to-transparent"
      @click="emit('scrollActive')"
    >
      <span class="flex size-11 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 sm:size-10 dark:text-amber-400">
        <UIcon name="i-lucide-download" class="size-5" />
      </span>
      <span class="min-w-0 flex-1">
        <span class="block text-3xl leading-tight font-extrabold text-zinc-900 tabular-nums dark:text-white">
          {{ stats.activeTorrents }}
        </span>
        <span class="block text-xs leading-snug text-zinc-500 dark:text-zinc-400">
          {{ isAdmin ? t('dashboard.activeTorrentsAll') : t('dashboard.activeTorrents') }}
        </span>
      </span>
      <span class="shrink-0 text-right text-xs text-zinc-400 sm:text-left dark:text-zinc-500">
        {{ t('common.limit') }}: {{ activeTorrentLimit ?? '—' }}
      </span>
      <UIcon name="i-lucide-chevron-right" class="size-4 shrink-0 text-zinc-400 sm:hidden dark:text-zinc-500" />
    </button>

    <button
      type="button"
      class="flex min-h-[76px] items-center gap-3 p-4 text-left transition-colors duration-150 hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-500 active:bg-zinc-100 sm:min-h-0 sm:flex-col sm:items-stretch sm:gap-1 sm:border-r sm:p-5 dark:border-white/10 dark:hover:bg-white/5 dark:active:bg-white/10"
      @click="emit('goDownloads')"
    >
      <span class="flex size-11 shrink-0 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-600 sm:size-10 dark:text-cyan-400">
        <UIcon name="i-lucide-clock" class="size-5" />
      </span>
      <span class="min-w-0 flex-1">
        <span class="block text-2xl leading-tight font-extrabold text-zinc-900 tabular-nums sm:text-3xl dark:text-white">
          {{ stats.downloadsToday }}
        </span>
        <span class="block text-xs leading-snug text-zinc-500 dark:text-zinc-400">
          {{ isAdmin ? t('dashboard.downloadsTodayAll') : t('dashboard.downloadsToday') }}
        </span>
      </span>
      <span class="shrink-0 text-right text-xs text-zinc-400 sm:text-left dark:text-zinc-500">
        {{ t('common.limit') }}: {{ dailyDownloadLimit ?? '—' }}
      </span>
    </button>

    <button
      type="button"
      class="flex min-h-[76px] items-center gap-3 border-l border-zinc-200/80 p-4 text-left transition-colors duration-150 hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-500 active:bg-zinc-100 sm:min-h-0 sm:flex-col sm:items-stretch sm:gap-1 sm:border-l-0 sm:p-5 dark:border-white/10 dark:hover:bg-white/5 dark:active:bg-white/10"
      @click="emit('goDownloads')"
    >
      <span class="flex size-11 shrink-0 items-center justify-center rounded-xl bg-green-500/15 text-green-600 sm:size-10 dark:text-green-400">
        <UIcon name="i-lucide-check-circle" class="size-5" />
      </span>
      <span class="min-w-0 flex-1">
        <span class="block text-2xl leading-tight font-extrabold text-zinc-900 tabular-nums sm:text-3xl dark:text-white">
          {{ stats.completedToday }}
        </span>
        <span class="block text-xs leading-snug text-zinc-500 dark:text-zinc-400">
          {{ isAdmin ? t('dashboard.completedAll') : t('dashboard.completed') }}
        </span>
      </span>
      <span class="shrink-0 text-right text-xs text-zinc-400 sm:text-left dark:text-zinc-500">
        {{ t('dashboard.maxSize') }}: {{ maxTorrentSizeGb ?? '—' }}GB
      </span>
    </button>
  </div>
</template>
