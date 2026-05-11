<script setup lang="ts">
defineProps<{
  items: Array<{ label: string; to?: string }>
}>()
</script>

<template>
  <nav aria-label="Breadcrumb" class="mb-4 flex flex-wrap items-center gap-2 text-sm print:hidden">
    <template v-for="(item, i) in items" :key="i">
      <span v-if="i > 0" class="text-gray-300" aria-hidden="true">/</span>
      <NuxtLink
        v-if="item.to && i < items.length - 1"
        :to="item.to"
        class="text-blue-600 hover:underline"
      >
        {{ item.label }}
      </NuxtLink>
      <span
        v-else
        class="text-gray-600"
        :aria-current="i === items.length - 1 ? 'page' : undefined"
      >
        {{ item.label }}
      </span>
    </template>
  </nav>
</template>
