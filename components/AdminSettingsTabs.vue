<script setup lang="ts">
const route = useRoute()

const tabs = [
  { to: '/admin/settings/general', label: 'General' },
  { to: '/admin/settings/home', label: 'Home page' },
  { to: '/admin/settings/auction', label: 'Auction page' },
]

function isActive(item: { to: string }) {
  return route.path === item.to
}
</script>

<template>
  <nav class="mb-5 flex gap-1 border-b">
    <NuxtLink
      v-for="t in tabs"
      :key="t.to"
      :to="t.to"
      class="shrink-0 border-b-2 px-3 py-2 text-sm whitespace-nowrap transition-colors"
      :class="isActive(t)
        ? 'border-blue-600 font-medium text-blue-700'
        : 'border-transparent text-gray-600 hover:text-gray-900'"
    >
      {{ t.label }}
    </NuxtLink>
  </nav>
</template>
