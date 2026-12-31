<script setup lang="ts">
// Driven by Nuxt UI's UOverlayProvider (rendered by UApp) via v-model:open + @close
const open = defineModel<boolean>('open', { default: false })

// Reinforce the dialog's own scroll lock: touch scrolling must not leak to
// the page behind the confirm dialog in installed PWAs.
useScrollLock(() => open.value)

defineProps<{
  title: string
  description: string
  confirmLabel?: string
  cancelLabel?: string
  loading?: boolean
}>()

const emit = defineEmits<{
  confirm: []
  close: [value: boolean]
}>()

function onConfirm() {
  emit('confirm')
  emit('close', true)
}

function onCancel() {
  emit('close', false)
}
</script>

<template>
  <UModal v-model:open="open">
    <template #header>
      <h3 class="text-lg font-semibold text-zinc-900 dark:text-white">{{ title }}</h3>
    </template>
    <template #body>
      <p class="text-sm text-zinc-600 dark:text-zinc-400">{{ description }}</p>
    </template>
    <template #footer>
      <div class="flex justify-end gap-2">
        <UButton variant="soft" :label="cancelLabel" @click="onCancel" />
        <UButton color="error" :label="confirmLabel" :loading="loading" @click="onConfirm" />
      </div>
    </template>
  </UModal>
</template>
