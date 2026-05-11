<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: ['admin'] })

// English is the only locale we expose in the editor right now. The backend
// payload still carries He/Ru fields (existing data is preserved), and the
// PATCH semantics — "missing keys leave fields alone" — mean we won't
// clobber translations if someone populated them via earlier UI / SQL.
type Home = {
  minyanId: number
  name: string
  shulId: number
  titleEn: string | null
  bodyEn: string | null
}

const { can } = useAuthz()
const session = useSessionStore()
const api = useAdminApi()

const minyanId = computed(() => session.effectiveAdminMinyanId)
const data = ref<Home | null>(null)
const draft = ref({
  titleEn: '',
  bodyEn: '',
})
const error = ref<string | null>(null)
const result = ref<string | null>(null)
const saving = ref(false)

async function load() {
  error.value = null
  if (minyanId.value == null) return
  try {
    const h = await api.get<Home>(`/minyanim/${minyanId.value}/home`)
    data.value = h
    draft.value = {
      titleEn: h.titleEn ?? '',
      bodyEn: h.bodyEn ?? '',
    }
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Failed to load home page'
  }
}

async function save() {
  if (!data.value) return
  saving.value = true
  error.value = null
  result.value = null
  try {
    // PATCH semantics: only send fields that changed. Empty strings are
    // honored as "clear" by the backend; missing keys leave fields alone.
    const patch: Record<string, string | null> = {}
    const keys: (keyof typeof draft.value)[] = ['titleEn', 'bodyEn']
    for (const k of keys) {
      const orig = (data.value[k as keyof Home] ?? '') as string
      if (draft.value[k] !== orig) patch[k] = draft.value[k]
    }
    if (Object.keys(patch).length === 0) {
      result.value = 'No changes'
      return
    }
    await api.patch(`/admin/minyanim/${minyanId.value}/home`, patch)
    result.value = 'Saved'
    await load()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Save failed'
  } finally {
    saving.value = false
  }
}

// Block setup until the initial fetch resolves so the inputs render with
// their values already populated. See the comment in general.vue for why
// `{ immediate: true }` alone wasn't enough.
await load()
watch(minyanId, () => { void load() })
</script>

<template>
  <div class="mx-auto max-w-3xl">
    <h1 class="text-2xl font-semibold">Settings</h1>
    <p v-if="data" class="mt-1 text-sm text-gray-500">
      Editing home page for: {{ data.name }} · id {{ data.minyanId }}
    </p>

    <AdminSettingsTabs class="mt-5" />

    <p v-if="error" class="mt-3 rounded bg-red-50 px-3 py-2 text-sm text-red-700">{{ error }}</p>
    <p v-if="result" class="mt-3 rounded bg-green-50 px-3 py-2 text-sm text-green-700">{{ result }}</p>
    <p v-if="!can('EDIT_MINYAN_SETTINGS')" class="mt-3 rounded bg-amber-50 px-3 py-2 text-sm text-amber-800">
      Read-only: editing requires EDIT_MINYAN_SETTINGS for this minyan.
    </p>

    <form class="mt-4 space-y-6" @submit.prevent="save">
      <fieldset class="rounded-lg border bg-white p-4">
        <label class="block text-sm">
          <span class="mb-1 block">Title</span>
          <input
            v-model="draft.titleEn"
            class="w-full rounded border px-3 py-2"
            :disabled="!can('EDIT_MINYAN_SETTINGS')"
          >
        </label>
        <label class="mt-3 block text-sm">
          <span class="mb-1 block">Body (markdown)</span>
          <textarea
            v-model="draft.bodyEn"
            rows="6"
            class="w-full rounded border px-3 py-2 font-mono text-sm"
            :disabled="!can('EDIT_MINYAN_SETTINGS')"
          />
        </label>
      </fieldset>

      <div class="flex justify-end">
        <button
          type="submit"
          class="btn-primary"
          :disabled="!can('EDIT_MINYAN_SETTINGS') || saving"
        >
          {{ saving ? 'Saving…' : 'Save' }}
        </button>
      </div>
    </form>
  </div>
</template>
