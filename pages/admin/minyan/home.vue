<script setup lang="ts">
// Minyan home editor moved under /admin/settings/home. Keep this route alive
// for bookmarks.
definePageMeta({
  middleware: () => navigateTo('/admin/settings/home', { replace: true }),
})
</script>

<template>
  <div />
</template>
