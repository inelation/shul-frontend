<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: ['admin'] })

// Edits the per-minyan header/footer applied to every auction view in this
// minyan. Both fields are optional markdown — empty values render nothing
// on the member side. The backend stores these on `minyanim` (via the same
// /home endpoint as the home page; the API is additive on those keys).
//
// English is the only locale we expose in the editor right now. Existing
// He/Ru data on the backend is preserved by PATCH semantics (missing keys
// leave fields alone).

type Presentation = {
  minyanId: number
  name: string
  shulId: number
  auctionHeaderEn: string | null
  auctionFooterEn: string | null
}

const { can } = useAuthz()
const session = useSessionStore()
const api = useAdminApi()

const minyanId = computed(() => session.effectiveAdminMinyanId)
const data = ref<Presentation | null>(null)
const draft = ref({
  auctionHeaderEn: '',
  auctionFooterEn: '',
})
const error = ref<string | null>(null)
const result = ref<string | null>(null)
const saving = ref(false)

async function load() {
  error.value = null
  if (minyanId.value == null) return
  try {
    const p = await api.get<Presentation>(`/minyanim/${minyanId.value}/home`)
    data.value = p
    draft.value = {
      auctionHeaderEn: p.auctionHeaderEn ?? '',
      auctionFooterEn: p.auctionFooterEn ?? '',
    }
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Failed to load auction-page settings'
  }
}

async function save() {
  if (!data.value) return
  saving.value = true
  error.value = null
  result.value = null
  try {
    const patch: Record<string, string | null> = {}
    const keys: (keyof typeof draft.value)[] = ['auctionHeaderEn', 'auctionFooterEn']
    for (const k of keys) {
      const orig = (data.value[k as keyof Presentation] ?? '') as string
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

// Block setup until the initial fetch resolves so the textareas render with
// their values already populated. See the comment in general.vue for why
// `{ immediate: true }` alone wasn't enough.
await load()
watch(minyanId, () => { void load() })
</script>

<template>
  <div class="mx-auto max-w-3xl">
    <h1 class="text-2xl font-semibold">Settings</h1>
    <p v-if="data" class="mt-1 text-sm text-gray-500">
      Editing auction page for: {{ data.name }} · id {{ data.minyanId }}
    </p>

    <AdminSettingsTabs class="mt-5" />

    <p class="mb-4 text-sm text-gray-600">
      Header and footer markdown render on every auction view in this minyan
      (above and below the lot list). Useful for disclaimers, payment
      instructions, contact info, etc. Leave blank to render nothing.
    </p>

    <p v-if="error" class="mt-3 rounded bg-red-50 px-3 py-2 text-sm text-red-700">{{ error }}</p>
    <p v-if="result" class="mt-3 rounded bg-green-50 px-3 py-2 text-sm text-green-700">{{ result }}</p>
    <p v-if="!can('EDIT_MINYAN_SETTINGS')" class="mt-3 rounded bg-amber-50 px-3 py-2 text-sm text-amber-800">
      Read-only: editing requires EDIT_MINYAN_SETTINGS for this minyan.
    </p>

    <form class="mt-4 space-y-6" @submit.prevent="save">
      <fieldset class="rounded-lg border bg-white p-4">
        <label class="block text-sm">
          <span class="mb-1 block">Header (markdown)</span>
          <textarea
            v-model="draft.auctionHeaderEn"
            rows="4"
            class="w-full rounded border px-3 py-2 font-mono text-sm"
            :disabled="!can('EDIT_MINYAN_SETTINGS')"
          />
        </label>
        <label class="mt-3 block text-sm">
          <span class="mb-1 block">Footer (markdown)</span>
          <textarea
            v-model="draft.auctionFooterEn"
            rows="4"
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
