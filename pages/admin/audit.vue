<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: ['admin'] })

type AuditLog = {
  id: number
  userId: number | null
  userName: string | null
  action: string
  entityType: string
  entityId: number | null
  details: string | null
  ipAddress: string | null
  createdAt: string
}

type TimeRange = 'all' | 'today' | '7d' | '30d'

const session = useSessionStore()
// Audit log is shul-scoped (path includes shulId), so tab switching does
// not change what's displayed. useAdminApi keeps the X-Minyan-Id header
// in sync for tenancy guards but no per-tab refetch is needed.
const api = useAdminApi()
const shulId = session.shulId

const logs = ref<AuditLog[]>([])
const entityType = ref('')
const action = ref('')
const userQuery = ref('')
const timeRange = ref<TimeRange>('all')
const page = ref(0)
const totalPages = ref(0)
const total = ref(0)
const error = ref<string | null>(null)
const loading = ref(false)

// "Today" is the local-day boundary, not a fixed 24h window — matches what
// the user means when they ask "what happened today."
function sinceFor(r: TimeRange): string | null {
  if (r === 'all') return null
  if (r === 'today') {
    const d = new Date()
    d.setHours(0, 0, 0, 0)
    return d.toISOString()
  }
  const days = r === '7d' ? 7 : 30
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString()
}

async function load() {
  error.value = null
  loading.value = true
  try {
    const params = new URLSearchParams({ page: String(page.value), pageSize: '50' })
    if (entityType.value) params.set('entityType', entityType.value)
    if (action.value.trim()) params.set('action', action.value.trim())
    if (userQuery.value.trim()) params.set('userQuery', userQuery.value.trim())
    const since = sinceFor(timeRange.value)
    if (since) params.set('since', since)

    const res = await api.get<{ content: AuditLog[]; totalPages: number; totalElements: number }>(
      `/admin/shuls/${shulId}/audit-logs?${params}`,
    )
    logs.value = res.content
    totalPages.value = res.totalPages
    total.value = res.totalElements
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'load failed'
  } finally {
    loading.value = false
  }
}

// Debounce keystrokes on the text fields so each character doesn't fire a
// query. Other filters change less frequently so we just reset and reload.
let textTimer: ReturnType<typeof setTimeout> | null = null
function onTextChange() {
  if (textTimer) clearTimeout(textTimer)
  textTimer = setTimeout(() => { page.value = 0; load() }, 300)
}

function onSelectChange() { page.value = 0; load() }

function next() { if (page.value + 1 < totalPages.value) { page.value++; load() } }
function prev() { if (page.value > 0) { page.value--; load() } }

function reset() {
  entityType.value = ''
  action.value = ''
  userQuery.value = ''
  timeRange.value = 'all'
  page.value = 0
  load()
}

onMounted(load)
</script>

<template>
  <div class="mx-auto max-w-5xl">
    <h1 class="mb-4 text-2xl font-semibold">Audit log</h1>

    <div v-if="error" class="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{{ error }}</div>

    <section class="mb-4 rounded-lg border bg-white p-4">
      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label class="text-sm font-medium text-gray-700">
          User
          <input
            v-model="userQuery"
            type="text"
            placeholder="name or email"
            class="input mt-1"
            @input="onTextChange"
          >
        </label>

        <label class="text-sm font-medium text-gray-700">
          Action
          <input
            v-model="action"
            type="text"
            placeholder="e.g. FINALIZE_LOT, UPDATE_AUCTION"
            class="input mt-1"
            @input="onTextChange"
          >
        </label>

        <label class="text-sm font-medium text-gray-700">
          Entity type
          <select v-model="entityType" class="input mt-1" @change="onSelectChange">
            <option value="">All</option>
            <option value="auction">auction</option>
            <option value="lot">lot</option>
            <option value="invitation">invitation</option>
            <option value="user">user</option>
            <option value="membership">membership</option>
            <option value="minyan">minyan</option>
            <option value="shul">shul</option>
          </select>
        </label>

        <label class="text-sm font-medium text-gray-700">
          Time
          <select v-model="timeRange" class="input mt-1" @change="onSelectChange">
            <option value="all">All time</option>
            <option value="today">Today</option>
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
          </select>
        </label>
      </div>

      <div class="mt-3 flex items-center gap-3 text-xs text-gray-600">
        <span v-if="loading" class="text-gray-500">Loading…</span>
        <span v-else>{{ total }} {{ total === 1 ? 'entry' : 'entries' }}</span>
        <button type="button" class="ms-auto text-blue-600 hover:underline" @click="reset">Reset filters</button>
      </div>
    </section>

    <div class="overflow-x-auto -mx-4 rounded-xl border border-slate-200 bg-white shadow-sm sm:mx-0">
      <table class="w-full text-sm">
        <thead class="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
          <tr>
            <th class="py-3 ps-4 pe-6 text-start font-medium">When</th>
            <th class="py-3 pe-6 text-start font-medium">User</th>
            <th class="py-3 pe-6 text-start font-medium">Action</th>
            <th class="py-3 pe-6 text-start font-medium">Entity</th>
            <th class="py-3 pe-4 text-start font-medium">Details</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100">
          <tr v-for="l in logs" :key="l.id" class="odd:bg-white even:bg-slate-50/40 hover:bg-sky-50/60">
            <td class="py-3 ps-4 pe-6 whitespace-nowrap font-mono text-xs text-slate-600">
              {{ new Date(l.createdAt).toLocaleString() }}
            </td>
            <td class="py-3 pe-6 text-slate-700">{{ l.userName ?? '—' }}</td>
            <td class="py-3 pe-6">
              <span class="inline-flex rounded-md bg-sky-50 px-2 py-0.5 text-xs font-medium text-sky-700 ring-1 ring-inset ring-sky-200">
                {{ l.action }}
              </span>
            </td>
            <td class="py-3 pe-6 text-slate-600">
              {{ l.entityType }}<span v-if="l.entityId" class="text-slate-400">#{{ l.entityId }}</span>
            </td>
            <td class="py-3 pe-4 text-xs text-slate-500">{{ l.details }}</td>
          </tr>
          <tr v-if="!logs.length && !loading">
            <td colspan="5" class="py-6 text-center text-sm text-slate-500">No entries match the current filters.</td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="mt-4 flex items-center gap-3 text-sm">
      <button class="btn-secondary text-xs" :disabled="page === 0" @click="prev">Prev</button>
      <span class="text-gray-600">Page {{ page + 1 }} / {{ Math.max(1, totalPages) }}</span>
      <button class="btn-secondary text-xs" :disabled="page + 1 >= totalPages" @click="next">Next</button>
    </div>
  </div>
</template>
