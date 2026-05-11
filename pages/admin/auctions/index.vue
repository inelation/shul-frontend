<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: ['admin'] })

type Auction = {
  id: number
  name: string
  type: string
  eventDate: string
  status: string
  startsAt: string | null
  endsAt: string | null
  incrementAmount: number
}

type Template = { id: number; name: string; type: string; itemCount: number }

const session = useSessionStore()
if (!session.me) await session.loadMe()

const shulId = session.shulId

const api = useAdminApi()
const auctions = ref<Auction[]>([])
const templates = ref<Template[]>([])
const loading = ref(false)
const error = ref<string | null>(null)
const info = ref<string | null>(null)

const showCreate = ref(false)
const draft = reactive({
  name: '',
  type: 'shabbat',
  eventDate: '',
  endsAt: '',
  incrementAmount: 18,
  templateId: null as number | null,
})

// Pre-fill the form with the upcoming Shabbat defaults each time it's opened,
// so the dates stay correct as the week progresses.
function openCreate() {
  const def = shabbatDefaults()
  draft.name = def.name
  draft.type = def.type
  draft.eventDate = def.eventDate
  draft.endsAt = def.endsAt
  draft.incrementAmount = 18
  draft.templateId = null
  showCreate.value = true
}

function toggleCreate() {
  if (showCreate.value) showCreate.value = false
  else openCreate()
}

async function load() {
  loading.value = true
  error.value = null
  try {
    const [auctionsRes, templatesRes] = await Promise.all([
      api.get<{ content: Auction[] }>(`/admin/shuls/${shulId}/auctions?pageSize=100`),
      api.get<{ templates: Template[] }>(`/admin/shuls/${shulId}/lot-templates`),
    ])
    auctions.value = auctionsRes.content
    templates.value = templatesRes.templates ?? []
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'failed to load'
  } finally {
    loading.value = false
  }
}

async function create() {
  error.value = null
  try {
    const res = await api.post<{ ok: boolean; id: number }>('/admin/auctions', {
      shulId,
      name: draft.name,
      type: draft.type,
      eventDate: draft.eventDate,
      endsAt: draft.endsAt,
      incrementAmount: draft.incrementAmount,
      status: 'scheduled',
    })
    let msg = 'Auction created.'
    if (draft.templateId && res?.id) {
      try {
        await api.post(`/admin/shuls/${shulId}/auctions/${res.id}/apply-template`, {
          templateId: draft.templateId,
        })
        msg = 'Auction created and template applied.'
      } catch (e) {
        msg = `Auction created, but template failed to apply: ${e instanceof Error ? e.message : 'unknown'}`
      }
    }
    showCreate.value = false
    draft.name = ''
    draft.eventDate = ''
    draft.endsAt = ''
    draft.templateId = null
    info.value = msg
    await load()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'create failed'
  }
}

async function updateStatus(id: number, status: string) {
  try {
    await api.put(`/admin/auctions/${id}`, { status })
    await load()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'status update failed'
  }
}

async function remove(id: number) {
  if (!confirm('Delete this auction? Only draft or cancelled auctions can be deleted.')) return
  try {
    await api.del(`/admin/auctions/${id}`)
    await load()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'delete failed'
  }
}

const statusClass = (s: string) =>
  ({
    active: 'bg-green-100 text-green-800',
    scheduled: 'bg-blue-100 text-blue-800',
    draft: 'bg-gray-100 text-gray-700',
    ended: 'bg-gray-200 text-gray-600',
    cancelled: 'bg-red-100 text-red-700',
  }[s] ?? 'bg-gray-100 text-gray-700')

// Refetch when the admin tab strip selects a different minyan. The api
// instance is reactive (useAdminApi reads the active minyan via getter on
// each request), but the component still owns its own data and must
// re-issue the GETs to repopulate. immediate: true also covers initial load.
watch(() => session.effectiveAdminMinyanId, () => { void load() }, { immediate: true })
</script>

<template>
  <div class="mx-auto max-w-5xl">
    <div class="mb-4 flex flex-wrap items-center gap-3">
      <h1 class="text-2xl font-semibold">Auctions</h1>
      <div class="flex-1" />
      <button class="btn-primary text-xs" @click="toggleCreate">
        {{ showCreate ? 'Cancel' : 'New auction' }}
      </button>
    </div>

    <div v-if="error" class="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{{ error }}</div>
    <div v-if="info" class="mb-3 rounded-lg bg-green-50 p-3 text-sm text-green-700">{{ info }}</div>

    <section v-if="showCreate" class="mb-4 rounded-lg border bg-white p-4">
      <h2 class="mb-3 font-medium">New auction</h2>
      <form class="grid gap-4 sm:grid-cols-2" @submit.prevent="create">
        <label class="text-sm font-medium text-gray-700">
          Name
          <input v-model="draft.name" required class="input mt-1">
        </label>
        <label class="text-sm font-medium text-gray-700">
          Type
          <select v-model="draft.type" class="input mt-1">
            <option value="shabbat">Shabbat</option>
            <option value="yomtov">Yom Tov</option>
            <option value="other">Other</option>
          </select>
        </label>
        <label class="text-sm font-medium text-gray-700">
          Event date
          <input v-model="draft.eventDate" type="date" required class="input mt-1">
        </label>
        <label class="text-sm font-medium text-gray-700">
          Bidding ends at
          <input v-model="draft.endsAt" type="datetime-local" required class="input mt-1">
        </label>
        <label class="text-sm font-medium text-gray-700">
          Bid increment ($)
          <input v-model.number="draft.incrementAmount" type="number" min="1" required class="input mt-1">
        </label>
        <label class="text-sm font-medium text-gray-700 sm:col-span-2">
          Lot template (optional)
          <select v-model="draft.templateId" class="input mt-1">
            <option :value="null">— no template —</option>
            <option v-for="t in templates" :key="t.id" :value="t.id">
              {{ t.name }} ({{ t.itemCount }} items)
            </option>
          </select>
          <span class="mt-1 block text-xs font-normal text-gray-500">
            Applied immediately after the auction is created. You can apply or change a template later from the auction detail page.
          </span>
        </label>
        <div class="flex items-end sm:col-span-2">
          <button type="submit" class="btn-primary">Create auction</button>
        </div>
      </form>
    </section>

    <AppSpinner v-if="loading" />
    <EmptyState v-else-if="!auctions.length" message="No auctions yet." action-label="New auction" @action="openCreate" />

    <template v-else>
      <!-- Mobile cards -->
      <div class="space-y-3 sm:hidden">
        <NuxtLink
          v-for="a in auctions"
          :key="a.id"
          :to="`/admin/auctions/${a.id}`"
          class="block rounded-lg border bg-white p-4 hover:border-blue-300"
        >
          <div class="flex items-center justify-between gap-2">
            <span class="font-medium text-gray-900">{{ a.name }}</span>
            <span class="shrink-0 rounded px-2 py-0.5 text-xs" :class="statusClass(a.status)">{{ a.status }}</span>
          </div>
          <div class="mt-1 text-sm text-gray-500">
            {{ a.type }} · {{ a.eventDate }}
            <span v-if="a.endsAt"> · ends {{ new Date(a.endsAt).toLocaleDateString() }}</span>
          </div>
        </NuxtLink>
      </div>

      <!-- Desktop table -->
      <div class="hidden overflow-x-auto sm:block">
        <table class="w-full text-sm">
          <thead>
            <tr class="border-b text-gray-500">
              <th class="py-2.5 text-start">Name</th>
              <th class="py-2.5 text-start">Type</th>
              <th class="py-2.5 text-start">Event date</th>
              <th class="py-2.5 text-start">Ends at</th>
              <th class="py-2.5 text-start">Status</th>
              <th class="py-2.5" />
            </tr>
          </thead>
          <tbody>
            <tr v-for="a in auctions" :key="a.id" class="border-b hover:bg-gray-50">
              <td class="py-2.5">
                <NuxtLink :to="`/admin/auctions/${a.id}`" class="font-medium text-blue-600 hover:underline">
                  {{ a.name }}
                </NuxtLink>
              </td>
              <td class="py-2.5 text-gray-600">{{ a.type }}</td>
              <td class="py-2.5">{{ a.eventDate }}</td>
              <td class="py-2.5 text-gray-500">{{ a.endsAt ? new Date(a.endsAt).toLocaleString() : '—' }}</td>
              <td class="py-2.5">
                <span class="rounded px-2 py-0.5 text-xs" :class="statusClass(a.status)">{{ a.status }}</span>
              </td>
              <td class="py-2.5 text-end">
                <select
                  :value="a.status"
                  class="me-2 rounded-lg border border-gray-300 px-2 py-1.5 text-xs"
                  @change="updateStatus(a.id, ($event.target as HTMLSelectElement).value)"
                >
                  <option value="draft">draft</option>
                  <option value="scheduled">scheduled</option>
                  <option value="active">active</option>
                  <option value="ended">ended</option>
                  <option value="cancelled">cancelled</option>
                </select>
                <button
                  v-if="a.status === 'draft' || a.status === 'cancelled'"
                  class="text-xs text-red-600 hover:underline"
                  @click.prevent="remove(a.id)"
                >
                  Delete
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
  </div>
</template>
