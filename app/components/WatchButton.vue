<script setup lang="ts">
import type { WatchLinksPayload, WatchPlatform, WatchPreference, WatchTarget } from '#shared/watch'
import { detectWatchPlatform, rankWatchTargets } from '#shared/watch'

const props = defineProps<{
  tmdbId: number
  inLibrary: boolean
}>()

const { t } = useI18n()
const toast = useToast()
const { launch } = useWatchLauncher()
const { labelFor } = useWatchPreferences()

const payload = ref<WatchLinksPayload | null>(null)
const platform = ref<WatchPlatform>('other')
const preferredTarget = ref<WatchPreference>('auto')
const loading = ref(false)
const launching = ref(false)

const orderedTargets = computed(() =>
  payload.value ? rankWatchTargets(payload.value.targets, platform.value, preferredTarget.value) : []
)

async function loadLinks(): Promise<void> {
  loading.value = true
  try {
    payload.value = await $fetch<WatchLinksPayload>('/api/watch/links', {
      query: { tmdbId: props.tmdbId }
    })
    preferredTarget.value = payload.value.preferredTarget
  } catch {
    payload.value = { available: false, targets: [], preferredTarget: 'auto' }
  } finally {
    loading.value = false
  }
}

function iconFor(target: WatchTarget): string {
  return target.kind === 'web' ? 'i-lucide-globe' : 'i-lucide-app-window'
}

async function open(target?: WatchTarget): Promise<void> {
  if (launching.value || orderedTargets.value.length === 0) return
  launching.value = true
  try {
    const result = await launch(orderedTargets.value, platform.value, target ?? orderedTargets.value[0])
    if (result === 'web') {
      toast.add({ title: t('watch.openInBrowser'), color: 'info' })
    } else if (result === 'blocked') {
      toast.add({ title: t('watch.popupBlocked'), color: 'warning' })
    }
  } finally {
    launching.value = false
  }
}

const dropdownItems = computed(() =>
  orderedTargets.value.map((target) => ({
    label: t('watch.openIn', { app: labelFor(target.id) }),
    icon: iconFor(target),
    onSelect: () => {
      void open(target)
    }
  }))
)

onMounted(() => {
  platform.value = detectWatchPlatform(
    navigator.userAgent,
    navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1
  )
  if (props.inLibrary) {
    void loadLinks()
  }
})

watch(
  () => props.tmdbId,
  () => {
    payload.value = null
    if (import.meta.client && props.inLibrary) {
      void loadLinks()
    }
  }
)
</script>

<template>
  <div v-if="inLibrary" class="inline-flex items-center">
    <UButton
      color="primary"
      icon="i-lucide-play"
      size="lg"
      class="rounded-r-none font-semibold shadow-lg shadow-amber-500/25"
      :class="orderedTargets.length === 0 && !loading ? 'rounded-r-lg' : ''"
      :loading="loading || launching"
      :disabled="launching || (!loading && orderedTargets.length === 0)"
      data-testid="watch-button"
      @click="open()"
    >
      {{ t('watch.watch') }}
    </UButton>
    <UDropdownMenu v-if="orderedTargets.length > 0" :items="dropdownItems">
      <UButton
        color="primary"
        icon="i-lucide-chevron-down"
        size="lg"
        class="rounded-l-none border-l border-white/20 font-semibold"
        :aria-label="t('watch.choosePlayer')"
        :disabled="launching"
        data-testid="watch-options"
      />
    </UDropdownMenu>
  </div>
</template>
