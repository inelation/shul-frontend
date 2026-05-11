<script setup lang="ts">
// Invitations management folded into /admin/members as the second tab.
// Keep this route alive so any bookmarked /admin/invitations link lands
// on the right tab instead of 404'ing.
definePageMeta({
  middleware: () => navigateTo('/admin/members?tab=invitations', { replace: true }),
})
</script>

<template>
  <div />
</template>
