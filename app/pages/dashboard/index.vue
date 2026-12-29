<script setup lang="ts">
// The home page moved to /home; keep /dashboard as a redirect so existing
// bookmarks, PWA installs and notification links keep working.
await navigateTo('/home', { replace: true })
</script>

<template>
  <div />
</template>
