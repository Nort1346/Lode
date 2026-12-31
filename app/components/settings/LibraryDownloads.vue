<script setup lang="ts">
const { t } = useI18n()
const toast = useToast()

const blockInLibrary = ref(false)
const loading = ref(true)
const saving = ref(false)

async function fetchConfig() {
  loading.value = true
  try {
    const data = await $fetch<{ blockInLibrary: boolean }>('/api/admin/library-downloads')
    blockInLibrary.value = data.blockInLibrary
  } catch {
    // keep defaults
  } finally {
    loading.value = false
  }
}

async function saveEnabled(val: boolean) {
  saving.value = true
  try {
    await $fetch('/api/admin/library-downloads', { method: 'PUT', body: { blockInLibrary: val } })
    blockInLibrary.value = val
    toast.add({ title: t('settings.libraryDownloadsSaved'), color: 'success' })
  } catch (e: unknown) {
    toast.add({
      title: t('settings.libraryDownloadsError'),
      description: describeApiError(e, t).description,
      color: 'error'
    })
  } finally {
    saving.value = false
  }
}

onMounted(fetchConfig)
</script>

<template>
  <div class="card p-6 mb-4">
    <h2 class="text-lg font-semibold text-zinc-900 dark:text-white mb-1">{{ t('settings.libraryDownloadsTitle') }}</h2>
    <p class="text-sm text-zinc-500 dark:text-zinc-400 mb-4">{{ t('settings.libraryDownloadsDesc') }}</p>

    <div v-if="loading" class="space-y-3">
      <USkeleton class="h-8 w-full rounded-xl" />
    </div>
    <div v-else>
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-2">
          <UIcon
            :name="blockInLibrary ? 'i-lucide-check-circle' : 'i-lucide-x-circle'"
            class="size-4"
            :class="blockInLibrary ? 'text-green-500' : 'text-zinc-400'"
          />
          <label class="text-sm font-medium text-zinc-700 dark:text-zinc-300">{{
            t('settings.libraryDownloadsBlock')
          }}</label>
        </div>
        <USwitch :model-value="blockInLibrary" :disabled="saving" @update:model-value="saveEnabled" />
      </div>
      <p class="text-xs text-zinc-400 dark:text-zinc-500 mt-1">{{ t('settings.libraryDownloadsHint') }}</p>
    </div>
  </div>
</template>
