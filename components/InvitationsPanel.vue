<script setup lang="ts">
// Lifted verbatim from pages/admin/invitations.vue. The Members + Invitations
// page mounts this when the active tab is 'invitations'. No behaviour change.

type Invitation = {
  id: number
  email: string
  firstName: string | null
  lastName: string | null
  token: string
  status: string
  createdAt: string
  expiresAt: string | null
  claimedAt: string | null
  lastSentAt: string | null
  sendCount: number
  migrationTargetUserId: number | null
  roleOnClaim?: 'member' | 'admin' | 'rabbi'
}

type Member = {
  userId: number
  userName: string | null
  userEmail: string | null
  role: string
}

type Page<T> = {
  content: T[]
  page: number
  pageSize: number
  totalElements: number
  totalPages: number
  hasNext: boolean
  hasPrevious: boolean
}

type Filter = 'all' | 'unsent' | 'sent' | 'claimed' | 'expired'

// Marker the parent flips to scroll the create form into view when the
// "+ Invite member" button on the page header is clicked. defineExpose
// must run synchronously before any await, hence the early declaration.
const createSection = ref<HTMLElement | null>(null)
const newEmailInput = ref<HTMLInputElement | null>(null)
function focusCreate() {
  createSection.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  // Wait one frame so scrollIntoView and focus don't fight.
  requestAnimationFrame(() => newEmailInput.value?.focus())
}
defineExpose({ focusCreate })

const session = useSessionStore()
if (!session.me) await session.loadMe()

const api = useAdminApi()
const shulId = session.shulId

const invitations = ref<Invitation[]>([])
const members = ref<Member[]>([])
const totalElements = ref(0)
const totalPages = ref(0)
const error = ref<string | null>(null)
const info = ref<string | null>(null)

const filter = ref<Filter>('all')
const search = ref('')
const debouncedSearch = ref('')
const page = ref(0)
const pageSize = ref(25)
const selected = ref<Set<number>>(new Set())

const newEmail = ref('')
const newFirstName = ref('')
const newLastName = ref('')
const csvText = ref('')

const migrationMode = ref(false)
const migrationTargetUserId = ref<number | null>(null)
const roleOnClaim = ref<'member' | 'admin'>('member')

const memberById = computed(() => {
  const m = new Map<number, Member>()
  for (const x of members.value) m.set(x.userId, x)
  return m
})

const filterParams = computed<{ status?: string; sent?: boolean }>(() => {
  switch (filter.value) {
    case 'unsent':  return { status: 'pending', sent: false }
    case 'sent':    return { status: 'pending', sent: true }
    case 'claimed': return { status: 'claimed' }
    case 'expired': return { status: 'expired' }
    default:        return {}
  }
})

let searchTimer: ReturnType<typeof setTimeout> | null = null
watch(search, (v) => {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    debouncedSearch.value = v
    page.value = 0
  }, 250)
})

watch([filter, debouncedSearch, page, pageSize], () => { void load() })

const unsentCount = ref(0)
async function refreshUnsentCount() {
  try {
    const res = await api.get<Page<Invitation>>(
      `/admin/shuls/${shulId}/invitations?status=pending&sent=false&pageSize=1`,
    )
    unsentCount.value = res.totalElements
  } catch { /* ignore — count is decorative */ }
}

async function load() {
  error.value = null
  try {
    const params = new URLSearchParams()
    const f = filterParams.value
    if (f.status) params.set('status', f.status)
    if (f.sent !== undefined) params.set('sent', String(f.sent))
    if (debouncedSearch.value) params.set('q', debouncedSearch.value)
    params.set('page', String(page.value))
    params.set('pageSize', String(pageSize.value))

    const [inviteRes, memberRes] = await Promise.all([
      api.get<Page<Invitation>>(`/admin/shuls/${shulId}/invitations?${params}`),
      members.value.length === 0
        ? api.get<Member[]>(`/admin/shuls/${shulId}/users`)
        : Promise.resolve(members.value),
    ])
    invitations.value = inviteRes.content
    totalElements.value = inviteRes.totalElements
    totalPages.value = inviteRes.totalPages
    members.value = memberRes
    selected.value = new Set()
    void refreshUnsentCount()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'load failed'
  }
}

async function create() {
  error.value = null
  info.value = null
  if (migrationMode.value && !migrationTargetUserId.value) {
    error.value = 'Pick the existing member to migrate'
    return
  }
  try {
    const payload: {
      email: string
      firstName?: string
      lastName?: string
      migrationTargetUserId?: number
      roleOnClaim?: 'member' | 'admin'
    } = { email: newEmail.value }
    if (newFirstName.value.trim()) payload.firstName = newFirstName.value.trim()
    if (newLastName.value.trim()) payload.lastName = newLastName.value.trim()
    if (migrationMode.value && migrationTargetUserId.value) {
      payload.migrationTargetUserId = migrationTargetUserId.value
    }
    payload.roleOnClaim = roleOnClaim.value
    await api.post(`/admin/shuls/${shulId}/invitations`, payload)
    newEmail.value = ''
    newFirstName.value = ''
    newLastName.value = ''
    migrationMode.value = false
    migrationTargetUserId.value = null
    roleOnClaim.value = 'member'
    await load()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'create failed'
  }
}

async function sendOne(id: number) {
  try {
    await api.post(`/admin/shuls/${shulId}/invitations/${id}/send`, {})
    info.value = 'Sent'
    await load()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'send failed'
  }
}

async function sendSelected() {
  if (selected.value.size === 0) return
  if (!confirm(`Send ${selected.value.size} invitation(s)?`)) return
  try {
    const res = await api.post<{ successCount: number; failureCount: number }>(
      `/admin/shuls/${shulId}/invitations/bulk-send`,
      { invitationIds: Array.from(selected.value) },
    )
    info.value = `Sent ${res.successCount}, failed ${res.failureCount}`
    await load()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'bulk send failed'
  }
}

async function sendAllUnsent() {
  if (unsentCount.value === 0) return
  if (!confirm(`Send all ${unsentCount.value} unsent invitation(s)?`)) return
  try {
    const res = await api.post<{ successCount: number; failureCount: number; considered: number }>(
      `/admin/shuls/${shulId}/invitations/send-unsent`,
      {},
    )
    info.value = `Sent ${res.successCount} of ${res.considered}, failed ${res.failureCount}`
    await load()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'send-unsent failed'
  }
}

async function remove(id: number) {
  if (!confirm('Delete invitation?')) return
  try {
    await api.del(`/admin/invitations/${id}`)
    await load()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'delete failed'
  }
}

async function importCsv() {
  error.value = null
  info.value = null
  try {
    const res = await api.post<{ created: number; skipped: number }>(
      `/admin/shuls/${shulId}/invitations/bulk-csv`,
      { csv: csvText.value },
    )
    info.value = `Imported ${res.created}, skipped ${res.skipped}`
    csvText.value = ''
    await load()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'import failed'
  }
}

function onCsvFile(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file) return
  const reader = new FileReader()
  reader.onload = () => { csvText.value = String(reader.result ?? '') }
  reader.readAsText(file)
}

function migrationLabel(i: Invitation): string {
  const m = i.migrationTargetUserId != null ? memberById.value.get(i.migrationTargetUserId) : null
  if (!m) return `user #${i.migrationTargetUserId}`
  return m.userName || m.userEmail || `user #${m.userId}`
}

function fullName(i: Invitation): string {
  return [i.firstName, i.lastName].filter(Boolean).join(' ')
}

function relTime(iso: string | null): string {
  if (!iso) return '—'
  const ms = Date.now() - new Date(iso).getTime()
  if (ms < 60_000) return 'just now'
  const min = Math.floor(ms / 60_000)
  if (min < 60) return `${min}m ago`
  const hr = Math.floor(min / 60)
  if (hr < 24) return `${hr}h ago`
  const day = Math.floor(hr / 24)
  return `${day}d ago`
}

function toggleSelected(id: number, on: boolean) {
  const next = new Set(selected.value)
  if (on) next.add(id); else next.delete(id)
  selected.value = next
}

function toggleAll(on: boolean) {
  selected.value = on ? new Set(invitations.value.map((i) => i.id)) : new Set()
}

const allSelected = computed(() =>
  invitations.value.length > 0 && invitations.value.every((i) => selected.value.has(i.id)),
)

onMounted(load)
</script>

<template>
  <div>
    <div v-if="error" class="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{{ error }}</div>
    <div v-if="info" class="mb-3 rounded-lg bg-green-50 p-3 text-sm text-green-700">{{ info }}</div>

    <section ref="createSection" class="mb-6 rounded-lg border bg-white p-4">
      <h2 class="mb-3 font-medium">New invitation</h2>
      <div class="grid gap-2 sm:grid-cols-3">
        <input ref="newEmailInput" v-model="newEmail" type="email" placeholder="Email" class="input">
        <input v-model="newFirstName" placeholder="First name" class="input">
        <input v-model="newLastName" placeholder="Last name" class="input">
      </div>
      <div class="mt-2 max-w-xs">
        <select v-model="roleOnClaim" class="input">
          <option value="member">Member role on claim</option>
          <option value="admin">Admin role on claim</option>
        </select>
      </div>
      <button class="btn-primary mt-3" @click="create">Create</button>

      <label class="mt-3 flex items-center gap-2 text-sm text-gray-700">
        <input v-model="migrationMode" type="checkbox" class="h-4 w-4">
        Migrate an existing member to this email
      </label>

      <div v-if="migrationMode" class="mt-2">
        <select v-model="migrationTargetUserId" class="input max-w-md">
          <option :value="null">— pick existing member —</option>
          <option v-for="m in members" :key="m.userId" :value="m.userId">
            {{ m.userName || m.userEmail || `user #${m.userId}` }}
            <template v-if="m.userEmail"> · {{ m.userEmail }}</template>
            · {{ roleLabel(m.role) }}
          </option>
        </select>
        <p class="mt-1 text-xs text-gray-500">
          When this invitation is claimed, the selected member's Google account and email
          will be replaced. Their memberships, bids, and audit history are preserved.
        </p>
      </div>
    </section>

    <section class="mb-6 rounded-lg border bg-white p-4">
      <h2 class="mb-2 font-medium">Bulk import (CSV)</h2>
      <p class="mb-3 text-xs text-gray-500">One row per line: <code>email,firstName,lastName</code> (firstName/lastName optional). Header row optional.</p>
      <input type="file" accept=".csv,text/csv" class="mb-2 block text-sm" @change="onCsvFile">
      <textarea v-model="csvText" rows="4" class="input mb-3 font-mono text-xs" placeholder="email,firstName,lastName" />
      <button class="btn-primary" @click="importCsv">Import</button>
    </section>

    <!-- Toolbar: filter tabs + search + bulk actions -->
    <div class="mb-3 flex flex-wrap items-center gap-3">
      <nav class="flex flex-wrap gap-1 rounded-lg border bg-white p-1 text-sm">
        <button
          v-for="f in (['all', 'unsent', 'sent', 'claimed', 'expired'] as Filter[])"
          :key="f"
          type="button"
          class="rounded px-3 py-1.5"
          :class="filter === f ? 'bg-blue-600 text-white' : 'text-gray-700 hover:bg-gray-100'"
          @click="filter = f; page = 0"
        >
          {{ f }}<span v-if="f === 'unsent' && unsentCount > 0"> ({{ unsentCount }})</span>
        </button>
      </nav>
      <input
        v-model="search"
        type="search"
        placeholder="Search email or name…"
        class="input flex-1 min-w-[200px]"
      >
      <button
        class="btn-primary text-xs"
        :disabled="selected.size === 0"
        @click="sendSelected"
      >
        Send selected ({{ selected.size }})
      </button>
      <button
        class="btn-primary text-xs"
        :disabled="unsentCount === 0"
        @click="sendAllUnsent"
      >
        Send all unsent ({{ unsentCount }})
      </button>
    </div>

    <EmptyState v-if="!invitations.length" message="No invitations match the current filter." />

    <div v-else class="overflow-x-auto -mx-4 sm:mx-0">
      <table class="w-full text-sm">
        <thead>
          <tr class="border-b text-gray-500">
            <th class="py-2.5 w-8">
              <input
                type="checkbox"
                :checked="allSelected"
                @change="toggleAll(($event.target as HTMLInputElement).checked)"
              >
            </th>
            <th class="py-2.5 text-start">Email</th>
            <th class="py-2.5 text-start">Name</th>
            <th class="py-2.5 text-start">Status</th>
            <th class="py-2.5 text-start">Type</th>
            <th class="py-2.5 text-start">Role on claim</th>
            <th class="py-2.5 text-start">Sent</th>
            <th class="py-2.5 text-start">Created</th>
            <th class="py-2.5" />
          </tr>
        </thead>
        <tbody>
          <tr v-for="i in invitations" :key="i.id" class="border-b hover:bg-gray-50">
            <td class="py-2.5">
              <input
                type="checkbox"
                :checked="selected.has(i.id)"
                @change="toggleSelected(i.id, ($event.target as HTMLInputElement).checked)"
              >
            </td>
            <td class="py-2.5">{{ i.email }}</td>
            <td class="py-2.5 text-gray-700">{{ fullName(i) || '—' }}</td>
            <td class="py-2.5">
              <span
                class="rounded px-2 py-0.5 text-xs"
                :class="i.status === 'claimed' ? 'bg-green-100 text-green-800' : i.status === 'pending' ? 'bg-yellow-100 text-yellow-800' : 'bg-gray-100 text-gray-700'"
              >
                {{ i.status }}
              </span>
            </td>
            <td class="py-2.5">
              <span
                v-if="i.migrationTargetUserId != null"
                class="rounded bg-purple-100 px-2 py-0.5 text-xs text-purple-800"
              >
                migration → {{ migrationLabel(i) }}
              </span>
              <span v-else class="text-xs text-gray-500">new member</span>
            </td>
            <td class="py-2.5 text-xs text-gray-600">{{ roleLabel(i.roleOnClaim || 'member') }}</td>
            <td class="py-2.5 text-xs text-gray-600">
              <template v-if="i.lastSentAt">
                {{ relTime(i.lastSentAt) }}
                <span v-if="i.sendCount > 1" class="text-gray-400">· {{ i.sendCount }}×</span>
              </template>
              <template v-else>—</template>
            </td>
            <td class="py-2.5">{{ new Date(i.createdAt).toLocaleDateString() }}</td>
            <td class="py-2.5 text-end">
              <button v-if="i.status === 'pending'" class="me-2 text-xs text-blue-600 hover:underline" @click="sendOne(i.id)">
                {{ i.lastSentAt ? 'Resend' : 'Send' }}
              </button>
              <button class="text-xs text-red-600 hover:underline" @click="remove(i.id)">Delete</button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Pagination -->
    <div v-if="totalPages > 1" class="mt-4 flex items-center justify-between text-sm text-gray-600">
      <span>{{ totalElements }} total</span>
      <div class="flex items-center gap-2">
        <button
          class="rounded border px-2 py-1 disabled:opacity-50"
          :disabled="page === 0"
          @click="page = Math.max(0, page - 1)"
        >
          ← Prev
        </button>
        <span>Page {{ page + 1 }} of {{ totalPages }}</span>
        <button
          class="rounded border px-2 py-1 disabled:opacity-50"
          :disabled="page >= totalPages - 1"
          @click="page = page + 1"
        >
          Next →
        </button>
      </div>
    </div>
  </div>
</template>
