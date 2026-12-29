<script setup lang="ts">
const { loggedIn } = useUserSession()

if (loggedIn.value) {
  void navigateTo('/home')
} else {
  void navigateTo('/login')
}
</script>

<template>
  <div />
</template>
