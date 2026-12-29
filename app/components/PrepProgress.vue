<script setup lang="ts">
import type { Download } from '~/types/downloads'
import { getActivePrepPhase } from '~/utils/prep-progress'

const { t } = useI18n()

interface Props {
  download: Download
  delaySeconds: number
  countdownEnabled: boolean
}

const props = defineProps<Props>()

// Single bar for the phase running right now (import, then wait). Finished
// phases are not rendered: they would only restate the status badge.
const phase = computed(() => getActivePrepPhase(props.download, props.countdownEnabled, props.delaySeconds))

const presentation = computed(() => {
  if (phase.value === null) return null
  return phase.value.kind === 'import'
    ? {
        label: t('downloads.prepPhaseOrganize'),
        icon: 'i-lucide-package-open',
        tone: 'text-amber-600 dark:text-amber-400',
        bar: 'bg-amber-500 dark:bg-amber-400'
      }
    : {
        label: t('downloads.prepPhaseWait'),
        icon: 'i-lucide-hourglass',
        tone: 'text-sky-600 dark:text-sky-400',
        bar: 'bg-sky-500 dark:bg-sky-400'
      }
})
</script>

<template>
  <div v-if="phase !== null && presentation !== null" class="space-y-1">
    <div class="flex items-center justify-between text-sm">
      <span class="flex items-center gap-2 font-medium text-zinc-600 dark:text-zinc-300">
        <UIcon
          :name="presentation.icon"
          class="size-3.5"
          :class="phase.percent >= 100 ? 'text-green-500' : presentation.tone"
        />
        {{ presentation.label }}
      </span>
      <span
        class="font-medium tabular-nums"
        :class="phase.percent >= 100 ? 'text-green-600 dark:text-green-400' : presentation.tone"
      >
        {{ Math.round(phase.percent) }}%
      </span>
    </div>
    <div
      role="progressbar"
      :aria-valuenow="phase.percent"
      aria-valuemin="0"
      aria-valuemax="100"
      :aria-label="presentation.label"
      class="w-full h-2 rounded-full bg-zinc-200 dark:bg-white/10"
    >
      <div
        class="h-full min-w-0.5 rounded-full transition-[width] duration-1000 ease-linear motion-reduce:transition-none"
        :class="phase.percent >= 100 ? 'bg-green-500 dark:bg-green-400' : presentation.bar"
        :style="{ width: `${Math.max(phase.percent, 0.5)}%` }"
      />
    </div>
  </div>
</template>
