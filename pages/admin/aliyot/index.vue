<script setup lang="ts">
// Aliyot management folded into the Templates page as a tab. Keep this
// route alive so any bookmarked /admin/aliyot link lands the user on the
// right tab instead of 404'ing.
definePageMeta({
  middleware: () => navigateTo('/admin/templates?tab=aliyot', { replace: true }),
})
</script>

<template>
  <div />
</template>
