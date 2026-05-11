<script setup lang="ts">
// /admin/settings is a parent route — redirect to the first sub-tab.
definePageMeta({
  middleware: () => navigateTo('/admin/settings/general', { replace: true }),
})
</script>

<template>
  <div />
</template>
