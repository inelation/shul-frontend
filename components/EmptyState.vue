<script setup lang="ts">
defineProps<{
  message: string
  actionLabel?: string
  actionTo?: string
}>()

const emit = defineEmits<{ action: [] }>()
</script>

<template>
  <div class="rounded-lg border-2 border-dashed border-gray-200 px-6 py-10 text-center">
    <p class="text-gray-500">{{ message }}</p>
    <NuxtLink v-if="actionTo && actionLabel" :to="actionTo" class="btn-primary mt-4 inline-flex">
      {{ actionLabel }}
    </NuxtLink>
    <button v-else-if="actionLabel" class="btn-primary mt-4" @click="emit('action')">
      {{ actionLabel }}
    </button>
  </div>
</template>
