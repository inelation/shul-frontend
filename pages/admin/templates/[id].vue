<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: ['admin'] })

type Aliyah = { id: number; name: string; titleEn: string | null; titleHe: string | null; titleRu: string | null }
type Item = { aliyahId: number; aliyahName?: string; orderNum: number; note: string }
type Template = { id: number; name: string; type: string; description: string; items: Item[] }

const session = useSessionStore()
const api = useAdminApi()
const route = useRoute()
const router = useRouter()
const shulId = session.shulId
const id = Number(route.params.id)

const name = ref('')
const type = ref('shabbat')
const description = ref('')
const items = ref<Item[]>([])
const aliyot = ref<Aliyah[]>([])
const error = ref<string | null>(null)
const info = ref<string | null>(null)
const saving = ref(false)

async function load() {
  error.value = null
  try {
    const [tpl, al] = await Promise.all([
      api.get<Template>(`/admin/shuls/${shulId}/lot-templates/${id}`),
      api.get<{ content: Aliyah[] }>(`/admin/shuls/${shulId}/aliyot`),
    ])
    name.value = tpl.name
    type.value = tpl.type
    description.value = tpl.description ?? ''
    items.value = (tpl.items ?? []).map((i) => ({
      aliyahId: i.aliyahId,
      orderNum: i.orderNum,
      note: i.note ?? '',
    }))
    aliyot.value = al.content ?? []
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'load failed'
  }
}

function addItem() {
  items.value.push({ aliyahId: 0, orderNum: items.value.length + 1, note: '' })
}

function removeItem(idx: number) {
  items.value.splice(idx, 1)
  items.value.forEach((it, i) => (it.orderNum = i + 1))
}

function move(idx: number, delta: -1 | 1) {
  const target = idx + delta
  if (target < 0 || target >= items.value.length) return
  const arr = items.value
  ;[arr[idx], arr[target]] = [arr[target], arr[idx]]
  arr.forEach((it, i) => (it.orderNum = i + 1))
}

async function save() {
  error.value = null
  info.value = null
  if (!name.value.trim()) {
    error.value = 'Name is required'
    return
  }
  if (!items.value.length || items.value.some((i) => !i.aliyahId)) {
    error.value = 'Add at least one item and pick an aliyah for each row'
    return
  }
  saving.value = true
  try {
    await api.put(`/admin/shuls/${shulId}/lot-templates/${id}`, {
      name: name.value,
      type: type.value,
      description: description.value,
      items: items.value.map((i) => ({ aliyahId: i.aliyahId, orderNum: i.orderNum, note: i.note })),
    })
    info.value = 'Saved.'
    await load()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'save failed'
  } finally {
    saving.value = false
  }
}

async function remove() {
  if (!confirm(`Delete template "${name.value}"?`)) return
  try {
    await api.del(`/admin/shuls/${shulId}/lot-templates/${id}`)
    router.push('/admin/templates')
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'delete failed'
  }
}

onMounted(load)
</script>

<template>
  <div class="mx-auto max-w-3xl">
    <AppBreadcrumb
      :items="[
        { label: 'Templates', to: '/admin/templates' },
        { label: name || 'Edit' },
      ]"
    />

    <h1 class="mb-4 text-2xl font-semibold">Edit template</h1>

    <div v-if="error" class="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{{ error }}</div>
    <div v-if="info" class="mb-3 rounded-lg bg-green-50 p-3 text-sm text-green-700">{{ info }}</div>

    <form class="space-y-4" @submit.prevent="save">
      <section class="rounded-lg border bg-white p-4">
        <div class="grid gap-3 sm:grid-cols-2">
          <label class="text-sm font-medium text-gray-700">
            Name
            <input v-model="name" required class="input mt-1">
          </label>
          <label class="text-sm font-medium text-gray-700">
            Type
            <select v-model="type" class="input mt-1">
              <option value="shabbat">Shabbat</option>
              <option value="yomtov">Yom Tov</option>
              <option value="other">Other</option>
            </select>
          </label>
          <label class="text-sm font-medium text-gray-700 sm:col-span-2">
            Description
            <textarea v-model="description" rows="2" class="input mt-1" />
          </label>
        </div>
      </section>

      <section class="rounded-lg border bg-white p-4">
        <div class="mb-3 flex items-center">
          <h2 class="font-medium">Items</h2>
          <div class="flex-1" />
          <button type="button" class="btn-secondary text-xs" @click="addItem">+ Add item</button>
        </div>

        <p v-if="!items.length" class="text-sm text-gray-500">No items. Click "Add item".</p>

        <div v-else class="space-y-2">
          <div v-for="(it, idx) in items" :key="idx" class="flex flex-wrap items-center gap-2 rounded-lg border p-3">
            <span class="w-8 text-sm text-gray-500">#{{ it.orderNum }}</span>
            <div class="flex flex-col">
              <button
                type="button"
                class="px-1 text-gray-500 hover:text-gray-900 disabled:opacity-30"
                :disabled="idx === 0"
                title="Move up"
                @click="move(idx, -1)"
              >↑</button>
              <button
                type="button"
                class="px-1 text-gray-500 hover:text-gray-900 disabled:opacity-30"
                :disabled="idx === items.length - 1"
                title="Move down"
                @click="move(idx, 1)"
              >↓</button>
            </div>
            <select v-model="it.aliyahId" class="input flex-1 min-w-[140px]">
              <option :value="0">— pick aliyah —</option>
              <option v-for="a in aliyot" :key="a.id" :value="a.id">{{ a.name }}</option>
            </select>
            <input v-model="it.note" placeholder="note (optional)" class="input flex-1 min-w-[140px]">
            <button type="button" class="text-xs text-red-600 hover:underline" @click="removeItem(idx)">Remove</button>
          </div>
        </div>
      </section>

      <div class="flex gap-2">
        <button type="submit" :disabled="saving" class="btn-primary">
          {{ saving ? 'Saving…' : 'Save changes' }}
        </button>
        <button type="button" class="btn-danger" @click="remove">Delete template</button>
      </div>
    </form>
  </div>
</template>
