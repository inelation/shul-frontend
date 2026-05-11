<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: ['admin', 'platform'] })

type Shul = { id: number; name: string; timezone: string; createdAt?: string | null }

const api = useApi()
const shuls = ref<Shul[]>([])
const loading = ref(false)
const error = ref<string | null>(null)
const draft = ref({ name: '', timezone: 'America/New_York' })
const submitting = ref(false)

async function load() {
  loading.value = true
  error.value = null
  try {
    shuls.value = await api.get<Shul[]>('/platform/shuls')
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Failed to load shuls'
  } finally {
    loading.value = false
  }
}

async function create() {
  if (!draft.value.name.trim() || !draft.value.timezone.trim()) return
  submitting.value = true
  error.value = null
  try {
    await api.post<Shul>('/platform/shuls', draft.value)
    draft.value = { name: '', timezone: 'America/New_York' }
    await load()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Create failed'
  } finally {
    submitting.value = false
  }
}

await load()
</script>

<template>
  <div class="mx-auto max-w-4xl">
    <div class="mb-6">
      <h1 class="text-2xl font-semibold">Platform · Shuls</h1>
      <p class="mt-1 text-sm text-gray-600">
        Create and manage shuls. Each shul hosts one or more minyanim, each owned by a Rabbi.
      </p>
    </div>

    <section class="mb-8 rounded-lg border bg-white p-4 shadow-sm">
      <h2 class="mb-3 font-medium">New shul</h2>
      <form class="grid gap-3 sm:grid-cols-[1fr_1fr_auto]" @submit.prevent="create">
        <input
          v-model="draft.name"
          class="rounded border px-3 py-2 text-sm"
          placeholder="Shul name"
          required
        >
        <input
          v-model="draft.timezone"
          class="rounded border px-3 py-2 text-sm"
          placeholder="Timezone (IANA, e.g. America/New_York)"
          required
        >
        <button
          type="submit"
          class="btn-primary text-sm"
          :disabled="submitting || !draft.name.trim() || !draft.timezone.trim()"
        >
          {{ submitting ? 'Creating…' : 'Create' }}
        </button>
      </form>
    </section>

    <p v-if="error" class="mb-3 rounded bg-red-50 px-3 py-2 text-sm text-red-700">{{ error }}</p>
    <p v-if="loading" class="text-sm text-gray-500">Loading…</p>

    <ul v-else-if="shuls.length" class="space-y-2">
      <li v-for="s in shuls" :key="s.id">
        <NuxtLink
          :to="`/admin/platform/shuls/${s.id}`"
          class="flex items-center justify-between rounded-lg border bg-white p-3 shadow-sm hover:border-blue-400"
        >
          <div>
            <div class="font-medium">{{ s.name }}</div>
            <div class="text-xs text-gray-500">{{ s.timezone }} · id {{ s.id }}</div>
          </div>
          <span class="text-sm text-blue-600">Open →</span>
        </NuxtLink>
      </li>
    </ul>
    <p v-else class="text-sm text-gray-500">No shuls yet. Create the first one above.</p>
  </div>
</template>
