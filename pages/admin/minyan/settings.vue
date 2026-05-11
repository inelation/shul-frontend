<script setup lang="ts">
// Settings consolidated under /admin/settings (and Leadership moved into
// /admin/members). Redirect bookmarked links to the new home.
definePageMeta({
  middleware: () => navigateTo('/admin/settings/general', { replace: true }),
})
</script>

<template>
  <div />
</template>
