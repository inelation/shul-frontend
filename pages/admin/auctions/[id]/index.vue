<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: ['admin'] })

type Auction = {
  id: number
  name: string
  type: string
  eventDate: string
  status: string
  endsAt: string | null
  increment?: number
  incrementAmount?: number
}

type Lot = {
  id: number
  aliyahId: number | null
  order?: number
  orderNum?: number
  aliyahName: string
  titleEn: string | null
  titleHe: string | null
  titleRu: string | null
  active: boolean
  note?: string | null
  currentBid: number | null
  currentBidderName: string | null
}

type Aliyah = {
  id: number
  name: string
  titleEn?: string | null
  titleHe?: string | null
  titleRu?: string | null
  active: boolean
}

type Template = { id: number; name: string; type: string; itemCount: number }

const route = useRoute()
const router = useRouter()
const id = Number(route.params.id)
const session = useSessionStore()
const shulId = session.shulId
const api = useAdminApi()

const auction = ref<Auction | null>(null)
const lots = ref<Lot[]>([])
const aliyot = ref<Aliyah[]>([])
const showInactiveLots = ref(false)
const newLot = ref<{ aliyahId: number | null; order: number | null; note: string }>({
  aliyahId: null,
  order: null,
  note: '',
})
const editing = ref<Record<number, { aliyahId: number; order: number; note: string }>>({})
const templates = ref<Template[]>([])
const selectedTemplate = ref<number | null>(null)
const error = ref<string | null>(null)
const info = ref<string | null>(null)
const saving = ref(false)

const endsAtLocal = ref('')

const minyanIdForAliyot = computed(() => session.effectiveAdminMinyanId)

function isoToLocal(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

async function load() {
  error.value = null
  // Drop stale data first so a failed reload (e.g., admin switched tabs to a
  // minyan where this auction id is out of scope) doesn't leave the user
  // staring at the previous minyan's auction.
  auction.value = null
  try {
    auction.value = await api.get<Auction>(`/auctions/${id}`)
    endsAtLocal.value = isoToLocal(auction.value.endsAt)
    await loadLots()
    const res = await api.get<{ templates: Template[] }>(`/admin/shuls/${shulId}/lot-templates`)
    templates.value = res.templates ?? []
    if (minyanIdForAliyot.value != null) {
      aliyot.value = await api.get<Aliyah[]>(`/admin/minyanim/${minyanIdForAliyot.value}/aliyot`)
    }
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'load failed'
  }
}

async function loadLots() {
  lots.value = await api.get<Lot[]>(
    `/auctions/${id}/lots?includeInactive=${showInactiveLots.value}`,
  )
}

watch(showInactiveLots, () => loadLots())

const usedAliyahIds = computed(
  () => new Set(lots.value.filter(l => l.active).map(l => l.aliyahId).filter((x): x is number => x != null)),
)
const availableAliyot = computed(() =>
  aliyot.value.filter(a => a.active && !usedAliyahIds.value.has(a.id)),
)

async function addLot() {
  if (newLot.value.aliyahId == null) return
  try {
    await api.post(`/admin/auctions/${id}/lots`, {
      aliyahId: newLot.value.aliyahId,
      order: newLot.value.order,
      note: newLot.value.note || null,
    })
    info.value = 'Aliyah added'
    newLot.value = { aliyahId: null, order: null, note: '' }
    await loadLots()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Add aliyah failed'
  }
}

function startEditLot(l: Lot) {
  editing.value[l.id] = {
    aliyahId: l.aliyahId ?? 0,
    order: l.orderNum ?? l.order ?? 0,
    note: l.note ?? '',
  }
}

function cancelEditLot(lotId: number) {
  const next = { ...editing.value }
  Reflect.deleteProperty(next, lotId)
  editing.value = next
}

async function saveLotEdit(l: Lot) {
  const draft = editing.value[l.id]
  if (!draft) return
  const body: Record<string, unknown> = {}
  if (draft.aliyahId && draft.aliyahId !== l.aliyahId) body.aliyahId = draft.aliyahId
  if (draft.order && draft.order !== (l.orderNum ?? l.order)) body.order = draft.order
  if ((draft.note ?? '') !== (l.note ?? '')) body.note = draft.note || null
  if (Object.keys(body).length === 0) {
    cancelEditLot(l.id)
    return
  }
  try {
    await api.put(`/admin/lots/${l.id}`, body)
    info.value = 'Aliyah updated'
    cancelEditLot(l.id)
    await loadLots()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Update aliyah failed'
  }
}

async function deleteLot(l: Lot) {
  if (!confirm(`Soft-delete aliyah "${l.aliyahName}"? Bid history is preserved; the aliyah can be restored later.`)) return
  try {
    await api.del(`/admin/lots/${l.id}`)
    info.value = 'Aliyah deactivated'
    await loadLots()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Deactivate failed'
  }
}

async function restoreLot(l: Lot) {
  try {
    await api.post(`/admin/lots/${l.id}/restore`, {})
    info.value = 'Aliyah restored'
    await loadLots()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Restore failed'
  }
}

async function save() {
  if (!auction.value) return
  saving.value = true
  error.value = null
  info.value = null
  try {
    await api.put(`/admin/auctions/${id}`, {
      name: auction.value.name,
      status: auction.value.status,
      eventDate: auction.value.eventDate,
      endsAt: endsAtLocal.value,
      incrementAmount: auction.value.incrementAmount ?? auction.value.increment,
    })
    info.value = 'Saved.'
    await load()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'save failed'
  } finally {
    saving.value = false
  }
}

async function applyTemplate() {
  if (!selectedTemplate.value) return
  error.value = null
  try {
    await api.post(`/admin/shuls/${shulId}/auctions/${id}/apply-template`, {
      templateId: selectedTemplate.value,
    })
    info.value = 'Template applied.'
    await load()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'apply failed'
  }
}

async function remove() {
  if (!auction.value) return
  if (!confirm(`Delete "${auction.value.name}"?`)) return
  try {
    await api.del(`/admin/auctions/${id}`)
    router.push('/admin/auctions')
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

// On admin tab change, the loaded auction may belong to the previous
// minyan. load() resets auction.value to null and re-fetches; if the new
// minyan can't see this auction id, bounce to the auction list rather
// than leaving the user on a stale or empty detail page.
watch(
  () => session.effectiveAdminMinyanId,
  async (next, prev) => {
    if (next === prev) return
    await load()
    if (!auction.value) router.push('/admin/auctions')
  },
  { immediate: true },
)
</script>

<template>
  <div class="mx-auto max-w-4xl">
    <AppBreadcrumb
      :items="[
        { label: 'Auctions', to: '/admin/auctions' },
        { label: auction?.name ?? 'Edit' },
      ]"
    />

    <div v-if="error" class="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{{ error }}</div>
    <div v-if="info" class="mb-3 rounded-lg bg-green-50 p-3 text-sm text-green-700">{{ info }}</div>

    <AppSpinner v-if="!auction" />

    <template v-else>
      <div class="mb-4 flex flex-wrap items-center gap-3">
        <h1 class="text-2xl font-semibold">{{ auction.name }}</h1>
        <span class="rounded px-2 py-0.5 text-xs" :class="statusClass(auction.status)">{{ auction.status }}</span>
        <div class="flex-1" />
        <NuxtLink
          :to="`/admin/auctions/${auction.id}/results`"
          class="btn-secondary text-xs"
          :class="auction.status === 'ended' ? 'ring-1 ring-blue-500' : ''"
          :title="auction.status === 'ended' ? 'Enter the offline winning bids for each aliyah' : 'Online results so far'"
        >
          {{ auction.status === 'ended' ? 'Finalize results' : 'Results' }}
        </NuxtLink>
        <NuxtLink :to="`/admin/auctions/${auction.id}/print`" class="btn-secondary text-xs">Print / PDF</NuxtLink>
      </div>

      <section class="mb-6 rounded-lg border bg-white p-4">
        <h2 class="mb-3 font-medium">Details</h2>
        <form class="grid gap-4 sm:grid-cols-2" @submit.prevent="save">
          <label class="text-sm font-medium text-gray-700">
            Name
            <input v-model="auction.name" class="input mt-1">
          </label>
          <label class="text-sm font-medium text-gray-700">
            Status
            <select v-model="auction.status" class="input mt-1">
              <option value="draft">draft</option>
              <option value="scheduled">scheduled</option>
              <option value="active">active</option>
              <option value="ended">ended</option>
              <option value="cancelled">cancelled</option>
            </select>
          </label>
          <label class="text-sm font-medium text-gray-700">
            Event date
            <input v-model="auction.eventDate" type="date" class="input mt-1">
          </label>
          <label class="text-sm font-medium text-gray-700">
            Bidding ends at
            <input v-model="endsAtLocal" type="datetime-local" class="input mt-1">
          </label>
          <label class="text-sm font-medium text-gray-700">
            Bid increment ($)
            <input
              :value="auction.incrementAmount ?? auction.increment"
              type="number"
              min="1"
              class="input mt-1"
              @input="auction.incrementAmount = Number(($event.target as HTMLInputElement).value)"
            >
          </label>
          <div class="flex flex-wrap gap-2 sm:col-span-2">
            <button type="submit" :disabled="saving" class="btn-primary">
              {{ saving ? 'Saving…' : 'Save changes' }}
            </button>
            <button
              v-if="auction.status === 'draft' || auction.status === 'cancelled'"
              type="button"
              class="btn-danger"
              @click="remove"
            >
              Delete auction
            </button>
          </div>
        </form>
      </section>

      <section class="mb-6 rounded-lg border bg-white p-4">
        <h2 class="mb-2 font-medium">Apply aliyah template</h2>
        <p class="mb-3 text-xs text-gray-500">
          Snapshot a template into this auction's aliyot. Existing aliyot with bids are preserved.
        </p>
        <div class="flex gap-2">
          <select v-model="selectedTemplate" class="input flex-1">
            <option :value="null">— pick a template —</option>
            <option v-for="t in templates" :key="t.id" :value="t.id">
              {{ t.name }} ({{ t.itemCount }} items)
            </option>
          </select>
          <button class="btn-primary shrink-0 bg-green-600 hover:bg-green-700" :disabled="!selectedTemplate" @click="applyTemplate">
            Apply
          </button>
        </div>
      </section>

      <section class="rounded-lg border bg-white p-4">
        <div class="mb-3 flex items-center justify-between gap-3">
          <h2 class="font-medium">Aliyot ({{ lots.filter(l => l.active).length }})</h2>
          <label class="flex items-center gap-2 text-xs text-gray-600">
            <input v-model="showInactiveLots" type="checkbox">
            Show inactive
          </label>
        </div>

        <p v-if="!lots.length" class="mb-3 text-sm text-gray-500">
          No aliyot yet. Apply a template above, or add a single aliyah below.
        </p>
        <div v-else class="-mx-4 mb-3 overflow-x-auto sm:mx-0">
          <table class="w-full text-sm">
            <thead>
              <tr class="border-b text-gray-500">
                <th class="py-2.5 text-start">#</th>
                <th class="py-2.5 text-start">Aliyah</th>
                <th class="py-2.5 text-start">Titles / note</th>
                <th class="py-2.5 text-end">Current bid</th>
                <th class="py-2.5 text-start">Bidder</th>
                <th class="py-2.5 text-end">Actions</th>
              </tr>
            </thead>
            <tbody>
              <template v-for="l in lots" :key="l.id">
                <tr v-if="!editing[l.id]" class="border-b" :class="{ 'bg-gray-50 text-gray-500': !l.active }">
                  <td class="py-2.5">{{ l.orderNum ?? l.order }}</td>
                  <td class="py-2.5" :class="{ 'line-through': !l.active }">
                    {{ l.aliyahName }}
                    <span v-if="!l.active" class="ms-1 text-xs italic">(inactive)</span>
                  </td>
                  <td class="py-2.5 text-xs text-gray-600">
                    {{ [l.titleEn, l.titleHe, l.titleRu].filter(Boolean).join(' · ') }}
                    <div v-if="l.note" class="mt-0.5 text-gray-500">{{ l.note }}</div>
                  </td>
                  <td class="py-2.5 text-end">{{ l.currentBid != null ? `$${l.currentBid}` : '—' }}</td>
                  <td class="py-2.5 text-gray-600">{{ l.currentBidderName ?? '—' }}</td>
                  <td class="py-2.5 text-end">
                    <div class="flex justify-end gap-1">
                      <button
                        v-if="l.active"
                        class="rounded bg-gray-100 px-2 py-1 text-xs hover:bg-gray-200"
                        @click="startEditLot(l)"
                      >Edit</button>
                      <button
                        v-if="l.active"
                        class="rounded bg-red-100 px-2 py-1 text-xs text-red-800 hover:bg-red-200"
                        @click="deleteLot(l)"
                      >Delete</button>
                      <button
                        v-else
                        class="rounded bg-green-100 px-2 py-1 text-xs text-green-800 hover:bg-green-200"
                        @click="restoreLot(l)"
                      >Restore</button>
                    </div>
                  </td>
                </tr>
                <tr v-else class="border-b bg-blue-50">
                  <td class="py-2.5">
                    <input
                      v-model.number="editing[l.id].order"
                      type="number" min="1"
                      class="w-16 rounded border px-2 py-1 text-sm"
                    >
                  </td>
                  <td class="py-2.5">
                    <select v-model.number="editing[l.id].aliyahId" class="w-full rounded border px-2 py-1 text-sm">
                      <option
                        v-for="a in aliyot.filter(x => x.active || x.id === editing[l.id].aliyahId)"
                        :key="a.id" :value="a.id"
                      >
                        {{ a.name }}
                      </option>
                    </select>
                  </td>
                  <td class="py-2.5" colspan="3">
                    <input
                      v-model="editing[l.id].note"
                      class="w-full rounded border px-2 py-1 text-sm"
                      placeholder="note (optional)"
                    >
                  </td>
                  <td class="py-2.5 text-end">
                    <div class="flex justify-end gap-1">
                      <button class="btn-primary text-xs" @click="saveLotEdit(l)">Save</button>
                      <button class="btn-secondary text-xs" @click="cancelEditLot(l.id)">Cancel</button>
                    </div>
                  </td>
                </tr>
              </template>
            </tbody>
          </table>
        </div>

        <!-- Add lot row -->
        <div class="rounded border border-dashed bg-gray-50 p-3">
          <h3 class="mb-2 text-xs font-medium uppercase tracking-wide text-gray-500">Add aliyah</h3>
          <p v-if="minyanIdForAliyot == null" class="text-sm text-amber-700">
            No active admin minyan — pick one in the switcher above.
          </p>
          <p v-else-if="!availableAliyot.length" class="text-sm text-gray-500">
            All active aliyot in this minyan are already on this auction. Manage the catalog at
            <NuxtLink to="/admin/aliyot" class="text-blue-600 hover:underline">/admin/aliyot</NuxtLink>.
          </p>
          <form
            v-else
            class="grid gap-2 sm:grid-cols-[1fr_120px_1fr_auto]"
            @submit.prevent="addLot"
          >
            <select v-model.number="newLot.aliyahId" class="rounded border px-3 py-2 text-sm" required>
              <option :value="null">— pick aliyah —</option>
              <option v-for="a in availableAliyot" :key="a.id" :value="a.id">
                {{ a.name }} {{ a.titleEn ? '· ' + a.titleEn : '' }}
              </option>
            </select>
            <input
              v-model.number="newLot.order" type="number" min="1"
              class="rounded border px-3 py-2 text-sm" placeholder="order (auto)"
            >
            <input
              v-model="newLot.note" class="rounded border px-3 py-2 text-sm"
              placeholder="note (optional)"
            >
            <button
              type="submit" class="btn-primary text-sm"
              :disabled="newLot.aliyahId == null"
            >
              Add aliyah
            </button>
          </form>
        </div>
      </section>
    </template>
  </div>
</template>
