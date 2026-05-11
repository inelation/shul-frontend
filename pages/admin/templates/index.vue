<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: ['admin'] })

type Template = {
  id: number
  name: string
  type: string
  description: string
  itemCount: number
}

type Aliyah = {
  id: number
  name: string
  titleEn?: string | null
  titleHe?: string | null
  titleRu?: string | null
  active: boolean
  createdAt?: string | null
  updatedAt?: string | null
}

const route = useRoute()
const router = useRouter()
const session = useSessionStore()
const api = useAdminApi()
const shulId = session.shulId
const { can } = useAuthz()

type Tab = 'templates' | 'aliyot'
const tab = ref<Tab>(route.query.tab === 'aliyot' ? 'aliyot' : 'templates')
watch(tab, (t) => {
  router.replace({ query: { ...route.query, tab: t } })
})

const error = ref<string | null>(null)
const info = ref<string | null>(null)

// ===== Templates =====
const templates = ref<Template[]>([])

async function loadTemplates() {
  try {
    const res = await api.get<{ templates: Template[] }>(`/admin/shuls/${shulId}/lot-templates`)
    templates.value = res.templates ?? []
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'load failed'
  }
}

async function removeTemplate(id: number, name: string) {
  if (!confirm(`Delete template "${name}"?`)) return
  try {
    await api.del(`/admin/shuls/${shulId}/lot-templates/${id}`)
    info.value = 'Template deleted.'
    await loadTemplates()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'delete failed'
  }
}

// ===== Aliyot catalog (per-minyan) =====
const minyanId = computed<number | null>(() => session.effectiveAdminMinyanId)
const aliyot = ref<Aliyah[]>([])
const showInactive = ref(false)
const draft = ref({ name: '', titleEn: '', titleHe: '', titleRu: '' })
const editing = ref<Record<number, { name: string; titleEn: string; titleHe: string; titleRu: string }>>({})

async function loadAliyot() {
  if (minyanId.value == null) return
  try {
    aliyot.value = await api.get<Aliyah[]>(
      `/admin/minyanim/${minyanId.value}/aliyot?includeInactive=${showInactive.value}`,
    )
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Failed to load aliyot'
  }
}

async function createAliyah() {
  if (minyanId.value == null) return
  if (!draft.value.name.trim()) return
  try {
    await api.post<Aliyah>(`/admin/minyanim/${minyanId.value}/aliyot`, {
      name: draft.value.name.trim(),
      titleEn: draft.value.titleEn.trim() || null,
      titleHe: draft.value.titleHe.trim() || null,
      titleRu: draft.value.titleRu.trim() || null,
    })
    info.value = `Aliyah '${draft.value.name}' created`
    draft.value = { name: '', titleEn: '', titleHe: '', titleRu: '' }
    await loadAliyot()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Create failed'
  }
}

function startEditAliyah(a: Aliyah) {
  editing.value[a.id] = {
    name: a.name,
    titleEn: a.titleEn ?? '',
    titleHe: a.titleHe ?? '',
    titleRu: a.titleRu ?? '',
  }
}

function cancelEditAliyah(id: number) {
  const next = { ...editing.value }
  Reflect.deleteProperty(next, id)
  editing.value = next
}

async function saveAliyahEdit(a: Aliyah) {
  if (minyanId.value == null) return
  const d = editing.value[a.id]
  if (!d) return
  const newName = d.name.trim()
  if (!newName) {
    error.value = 'Name cannot be blank'
    return
  }
  const body: Record<string, unknown> = {
    titleEn: d.titleEn || null,
    titleHe: d.titleHe || null,
    titleRu: d.titleRu || null,
  }
  if (newName !== a.name) body.name = newName
  try {
    await api.patch<Aliyah>(`/admin/minyanim/${minyanId.value}/aliyot/${a.id}`, body)
    info.value = `Aliyah '${newName}' updated`
    cancelEditAliyah(a.id)
    await loadAliyot()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Update failed'
  }
}

async function deactivateAliyah(a: Aliyah) {
  if (minyanId.value == null) return
  if (!confirm(`Deactivate aliyah "${a.name}"? Existing lots that reference it stay intact; new lots can no longer pick it.`)) return
  try {
    await api.del(`/admin/minyanim/${minyanId.value}/aliyot/${a.id}`)
    info.value = `Aliyah '${a.name}' deactivated`
    await loadAliyot()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Deactivate failed'
  }
}

async function restoreAliyah(a: Aliyah) {
  if (minyanId.value == null) return
  try {
    await api.post(`/admin/minyanim/${minyanId.value}/aliyot/${a.id}/restore`, {})
    info.value = `Aliyah '${a.name}' restored`
    await loadAliyot()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Restore failed'
  }
}

watch(showInactive, () => loadAliyot())

// Refetch BOTH lists when the admin tab strip selects a different minyan.
// Templates carry @TenantId on minyan_id (per-minyan) just like aliyot, so a
// tab switch must re-issue both GETs even though templates feel "shul-wide"
// at first glance — a template owned by minyan A is invisible from minyan B's
// context, and vice versa.
watch(minyanId, () => {
  void Promise.all([loadTemplates(), loadAliyot()])
}, { immediate: true })
</script>

<template>
  <div class="mx-auto max-w-4xl">
    <h1 class="mb-1 text-2xl font-semibold">Templates &amp; aliyot</h1>
    <p class="mb-4 text-sm text-gray-500">
      Aliyot are the canonical call-up catalog for this minyan. Templates bundle aliyot into a reusable
      lot list that admins snapshot into a Shabbat or Yom Tov auction.
    </p>

    <!-- Tabs -->
    <nav class="mb-5 flex gap-1 border-b">
      <button
        type="button"
        class="border-b-2 px-3 py-2 text-sm transition-colors"
        :class="tab === 'templates'
          ? 'border-blue-600 font-medium text-blue-700'
          : 'border-transparent text-gray-600 hover:text-gray-900'"
        @click="tab = 'templates'"
      >
        Templates
        <span class="ms-1 text-xs text-gray-500">({{ templates.length }})</span>
      </button>
      <button
        type="button"
        class="border-b-2 px-3 py-2 text-sm transition-colors"
        :class="tab === 'aliyot'
          ? 'border-blue-600 font-medium text-blue-700'
          : 'border-transparent text-gray-600 hover:text-gray-900'"
        @click="tab = 'aliyot'"
      >
        Aliyot
        <span class="ms-1 text-xs text-gray-500">({{ aliyot.length }})</span>
      </button>
    </nav>

    <p v-if="error" class="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{{ error }}</p>
    <p v-if="info" class="mb-3 rounded-lg bg-green-50 p-3 text-sm text-green-700">{{ info }}</p>

    <!-- Templates tab -->
    <section v-if="tab === 'templates'">
      <div class="mb-4 flex items-center">
        <p class="flex-1 text-sm text-gray-600">
          Templates define a reusable set of lots (aliyot) that can be snapshot into any auction.
        </p>
        <NuxtLink to="/admin/templates/new" class="btn-primary">New template</NuxtLink>
      </div>

      <EmptyState
        v-if="!templates.length"
        message="No templates yet."
        action-label="Create template"
        action-to="/admin/templates/new"
      />

      <div v-else class="-mx-4 overflow-x-auto sm:mx-0">
        <table class="w-full text-sm">
          <thead>
            <tr class="border-b text-gray-500">
              <th class="py-2.5 text-start">Name</th>
              <th class="py-2.5 text-start">Type</th>
              <th class="py-2.5 text-start">Description</th>
              <th class="py-2.5 text-end">Items</th>
              <th class="py-2.5" />
            </tr>
          </thead>
          <tbody>
            <tr v-for="t in templates" :key="t.id" class="border-b hover:bg-gray-50">
              <td class="py-2.5">
                <NuxtLink :to="`/admin/templates/${t.id}`" class="font-medium text-blue-600 hover:underline">
                  {{ t.name }}
                </NuxtLink>
              </td>
              <td class="py-2.5 text-gray-600">{{ t.type }}</td>
              <td class="py-2.5 text-gray-600">{{ t.description }}</td>
              <td class="py-2.5 text-end">{{ t.itemCount }}</td>
              <td class="py-2.5 text-end">
                <button class="text-xs text-red-600 hover:underline" @click="removeTemplate(t.id, t.name)">
                  Delete
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- Aliyot tab -->
    <section v-else-if="tab === 'aliyot'">
      <div v-if="minyanId == null" class="rounded border bg-amber-50 p-3 text-sm text-amber-800">
        You don't currently have an admin role on any minyan. The catalog is per-minyan.
      </div>

      <template v-else>
        <section class="mb-6 rounded-lg border bg-white p-4 shadow-sm">
          <h2 class="mb-3 font-medium">Add aliyah</h2>
          <form class="space-y-3" @submit.prevent="createAliyah">
            <div class="grid gap-3 sm:grid-cols-2">
              <label class="block text-xs text-gray-600">
                Name (stable id)
                <input
                  v-model="draft.name" required
                  class="mt-1 w-full rounded border px-3 py-2 text-sm"
                  placeholder="e.g. yom-tov-maftir"
                  :disabled="!can('MANAGE_TEMPLATES', { kind: 'minyan', id: minyanId })"
                >
              </label>
              <label class="block text-xs text-gray-600">
                Title (English)
                <input
                  v-model="draft.titleEn"
                  class="mt-1 w-full rounded border px-3 py-2 text-sm"
                  placeholder="English"
                  :disabled="!can('MANAGE_TEMPLATES', { kind: 'minyan', id: minyanId })"
                >
              </label>
              <label class="block text-xs text-gray-600">
                Title (עברית)
                <input
                  v-model="draft.titleHe"
                  class="mt-1 w-full rounded border px-3 py-2 text-sm"
                  placeholder="עברית"
                  :disabled="!can('MANAGE_TEMPLATES', { kind: 'minyan', id: minyanId })"
                >
              </label>
              <label class="block text-xs text-gray-600">
                Title (Русский)
                <input
                  v-model="draft.titleRu"
                  class="mt-1 w-full rounded border px-3 py-2 text-sm"
                  placeholder="Русский"
                  :disabled="!can('MANAGE_TEMPLATES', { kind: 'minyan', id: minyanId })"
                >
              </label>
            </div>
            <div class="flex justify-end">
              <button
                type="submit" class="btn-primary text-sm"
                :disabled="!draft.name.trim() || !can('MANAGE_TEMPLATES', { kind: 'minyan', id: minyanId })"
              >
                Add aliyah
              </button>
            </div>
          </form>
          <p class="mt-2 text-xs text-gray-500">
            Names must be unique within this minyan. Renaming an aliyah won't change historical lots that
            snapshotted the old name; analytics keep the same canonical id.
          </p>
        </section>

        <section class="rounded-lg border bg-white p-4 shadow-sm">
          <div class="mb-3 flex items-center justify-between">
            <h2 class="font-medium">Catalog</h2>
            <label class="flex items-center gap-2 text-xs text-gray-600">
              <input v-model="showInactive" type="checkbox">
              Show inactive
            </label>
          </div>
          <ul v-if="aliyot.length" class="space-y-2">
            <li
              v-for="a in aliyot" :key="a.id"
              class="rounded border p-3 text-sm"
              :class="{ 'bg-gray-50 text-gray-500': !a.active }"
            >
              <div v-if="!editing[a.id]" class="flex items-center justify-between gap-3">
                <div class="min-w-0 flex-1">
                  <div class="font-medium" :class="{ 'line-through': !a.active }">
                    {{ a.name }}
                    <span v-if="!a.active" class="ms-2 text-xs italic">(inactive)</span>
                  </div>
                  <div class="text-xs text-gray-600">
                    EN: {{ a.titleEn || '—' }} · HE: {{ a.titleHe || '—' }} · RU: {{ a.titleRu || '—' }}
                  </div>
                </div>
                <div class="flex gap-1">
                  <button
                    v-if="a.active"
                    class="rounded bg-gray-100 px-2 py-1 text-xs hover:bg-gray-200"
                    :disabled="!can('MANAGE_TEMPLATES', { kind: 'minyan', id: minyanId })"
                    @click="startEditAliyah(a)"
                  >Edit</button>
                  <button
                    v-if="a.active"
                    class="rounded bg-red-100 px-2 py-1 text-xs text-red-800 hover:bg-red-200"
                    :disabled="!can('MANAGE_TEMPLATES', { kind: 'minyan', id: minyanId })"
                    @click="deactivateAliyah(a)"
                  >Deactivate</button>
                  <button
                    v-else
                    class="rounded bg-green-100 px-2 py-1 text-xs text-green-800 hover:bg-green-200"
                    :disabled="!can('MANAGE_TEMPLATES', { kind: 'minyan', id: minyanId })"
                    @click="restoreAliyah(a)"
                  >Restore</button>
                </div>
              </div>
              <div v-else class="space-y-2">
                <div class="grid gap-2 sm:grid-cols-2">
                  <label class="block text-xs text-gray-600">
                    Name (stable id)
                    <input
                      v-model="editing[a.id].name"
                      class="mt-1 w-full rounded border px-3 py-2 text-sm"
                      placeholder="e.g. yom-tov-maftir"
                    >
                  </label>
                  <label class="block text-xs text-gray-600">
                    Title (English)
                    <input
                      v-model="editing[a.id].titleEn"
                      class="mt-1 w-full rounded border px-3 py-2 text-sm"
                      placeholder="English"
                    >
                  </label>
                  <label class="block text-xs text-gray-600">
                    Title (עברית)
                    <input
                      v-model="editing[a.id].titleHe"
                      class="mt-1 w-full rounded border px-3 py-2 text-sm"
                      placeholder="עברית"
                    >
                  </label>
                  <label class="block text-xs text-gray-600">
                    Title (Русский)
                    <input
                      v-model="editing[a.id].titleRu"
                      class="mt-1 w-full rounded border px-3 py-2 text-sm"
                      placeholder="Русский"
                    >
                  </label>
                </div>
                <div class="flex justify-end gap-2">
                  <button class="btn-secondary text-sm" @click="cancelEditAliyah(a.id)">Cancel</button>
                  <button class="btn-primary text-sm" @click="saveAliyahEdit(a)">Save</button>
                </div>
              </div>
            </li>
          </ul>
          <p v-else class="text-sm text-gray-500">
            No aliyot yet — the seed loaded the standard Shabbat call-ups.
          </p>
        </section>
      </template>
    </section>
  </div>
</template>
