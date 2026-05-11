<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: ['admin'] })

const session = useSessionStore()
const { can } = useAuthz()
const api = useAdminApi()

const error = ref<string | null>(null)
const result = ref<string | null>(null)
const minyanInfo = ref<{ id: number; name: string } | null>(null)
const renameDraft = ref('')

const minyanId = computed(() => session.effectiveAdminMinyanId)

async function load() {
  error.value = null
  if (minyanId.value == null) return
  try {
    const mins = await api.get<Array<{ id: number; name: string; shulId: number; shulName: string }>>('/shuls/me/minyanim')
    minyanInfo.value = mins.find((m) => m.id === minyanId.value) ?? null
    renameDraft.value = minyanInfo.value?.name ?? ''
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Failed to load minyan'
  }
}

async function rename() {
  if (!renameDraft.value.trim() || renameDraft.value === minyanInfo.value?.name) return
  try {
    await api.patch(`/admin/minyanim/${minyanId.value}`, { name: renameDraft.value.trim() })
    result.value = 'Minyan renamed'
    await session.loadMe()
    await load()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Rename failed'
  }
}

// Block setup until the initial fetch resolves so the input renders with its
// value already populated. A watcher with { immediate: true } would fire
// synchronously but not await — the component would mount empty and depend on
// Vue picking up the post-mount draft reassignment, which it sometimes misses
// until the next interaction (the "values appear after I type" symptom).
await load()

// Subsequent tab changes: refetch (no immediate, we already loaded above).
watch(minyanId, () => { void load() })
</script>

<template>
  <div class="mx-auto max-w-3xl">
    <h1 class="text-2xl font-semibold">Settings</h1>
    <p v-if="minyanInfo" class="mt-1 text-sm text-gray-500">
      Active minyan: {{ minyanInfo.name }} · id {{ minyanInfo.id }}
    </p>

    <AdminSettingsTabs class="mt-5" />

    <p v-if="error" class="mt-3 rounded bg-red-50 px-3 py-2 text-sm text-red-700">{{ error }}</p>
    <p v-if="result" class="mt-3 rounded bg-green-50 px-3 py-2 text-sm text-green-700">{{ result }}</p>

    <section class="mt-2 rounded-lg border bg-white p-4 shadow-sm">
      <h2 class="mb-3 font-medium">Rename</h2>
      <div class="flex gap-2">
        <input
          v-model="renameDraft"
          class="flex-1 rounded border px-3 py-2 text-sm"
          :disabled="!can('EDIT_MINYAN_SETTINGS')"
        >
        <button
          class="btn-primary text-sm"
          :disabled="!can('EDIT_MINYAN_SETTINGS') || renameDraft === minyanInfo?.name"
          @click="rename"
        >
          Save
        </button>
      </div>
      <p v-if="!can('EDIT_MINYAN_SETTINGS')" class="mt-2 text-xs text-gray-500">
        Renaming requires EDIT_MINYAN_SETTINGS.
      </p>
      <p class="mt-2 text-xs text-gray-500">
        Manage admins and view the admin cap from the
        <NuxtLink to="/admin/members" class="text-blue-600 hover:underline">Members page</NuxtLink>.
      </p>
    </section>
  </div>
</template>
