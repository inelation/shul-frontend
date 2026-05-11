<script setup lang="ts">
const props = defineProps<{
  minyanIds: number[]
  activeId: number | null
}>()

const emit = defineEmits<{
  select: [id: number]
}>()

const session = useSessionStore()

const minyanim = computed(() =>
  (session.me?.minyanim ?? []).filter((m) => props.minyanIds.includes(m.id)),
)
</script>

<template>
  <nav v-if="minyanim.length > 1" class="mb-4 flex flex-wrap gap-1 border-b">
    <button
      v-for="m in minyanim"
      :key="m.id"
      type="button"
      class="-mb-px border-b-2 px-3 py-2 text-sm"
      :class="m.id === activeId ? 'border-blue-600 font-medium text-blue-700' : 'border-transparent text-gray-600 hover:text-gray-900'"
      @click="emit('select', m.id)"
    >
      {{ m.name }}
    </button>
  </nav>
</template>
