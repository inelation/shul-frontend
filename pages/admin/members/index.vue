<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: ['admin'] })

type Member = {
  userId: number
  userName: string | null
  firstName: string | null
  lastName: string | null
  userEmail: string | null
  userPhone: string | null
  role: string
  status: string
  minyanId: number | null
  minyanName: string | null
  createdAt: string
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

type Tab = 'members' | 'invitations'

const route = useRoute()
const router = useRouter()
const session = useSessionStore()
const { can } = useAuthz()
if (!session.me) await session.loadMe()

const api = useAdminApi()
const shulId = session.shulId

const tab = ref<Tab>(route.query.tab === 'invitations' ? 'invitations' : 'members')
watch(tab, (t) => {
  router.replace({ query: { ...route.query, tab: t } })
})

// Forwarded ref so the page header's "+ Invite member" can scroll the
// embedded panel's create form into view.
const invitationsPanel = ref<{ focusCreate: () => void } | null>(null)
async function jumpToInvite() {
  tab.value = 'invitations'
  // Wait for v-if to mount the panel before calling focusCreate.
  await nextTick()
  // One more frame: the embedded panel mounts its own onMounted which
  // resolves async; defer to next microtask.
  setTimeout(() => invitationsPanel.value?.focusCreate(), 50)
}

// ===== Members tab state =====

const members = ref<Member[]>([])
const totalMembers = ref(0)
const totalPages = ref(0)
const error = ref<string | null>(null)
const info = ref<string | null>(null)

const search = ref('')
const debouncedSearch = ref('')
const minyanFilter = ref<number | 'all'>('all')
const roleFilter = ref<'all' | 'rabbi' | 'admin' | 'member'>('all')
const statusFilter = ref<'all' | 'active' | 'blocked'>('all')
const page = ref(0)
const pageSize = ref(25)

const expandedUserId = ref<number | null>(null)
function toggleExpanded(uid: number) {
  expandedUserId.value = expandedUserId.value === uid ? null : uid
}

let searchTimer: ReturnType<typeof setTimeout> | null = null
watch(search, (v) => {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    debouncedSearch.value = v
    page.value = 0
  }, 250)
})

watch(
  [debouncedSearch, minyanFilter, roleFilter, statusFilter, page, pageSize],
  () => { void loadMembers() },
)

async function loadMembers() {
  error.value = null
  try {
    const params = new URLSearchParams()
    if (debouncedSearch.value) params.set('q', debouncedSearch.value)
    if (minyanFilter.value !== 'all') params.set('minyanId', String(minyanFilter.value))
    if (roleFilter.value !== 'all') params.set('role', roleFilter.value)
    if (statusFilter.value !== 'all') params.set('status', statusFilter.value)
    params.set('page', String(page.value))
    params.set('pageSize', String(pageSize.value))

    const res = await api.get<Page<Member>>(`/admin/shuls/${shulId}/users?${params}`)
    members.value = res.content
    totalMembers.value = res.totalElements
    totalPages.value = res.totalPages
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Failed to load members'
  }
}

// Minyan options for the filter dropdown.
type MinyanLite = { id: number; name: string }
const minyanim = ref<MinyanLite[]>([])
async function loadMinyanim() {
  try {
    minyanim.value = await api.get<MinyanLite[]>(`/shuls/me/minyanim`).then(rows => rows.map(r => ({ id: r.id, name: r.name })))
  } catch { /* directory is decorative for the dropdown */ }
}

// Admin cap for the active admin minyan. Surfaced as a banner so the admin
// knows how many promote slots remain (cap is platform-only).
type Leadership = { minyanId: number; maxAdmins: number; currentAdminCount: number }
const adminCap = ref<Leadership | null>(null)
async function loadAdminCap() {
  adminCap.value = null
  const id = session.effectiveAdminMinyanId
  if (id == null) return
  try {
    adminCap.value = await api.get<Leadership>(`/admin/minyanim/${id}/admins`)
  } catch { /* banner is decorative; silently no-op on permission/visibility errors */ }
}
watch(() => session.effectiveAdminMinyanId, () => { void loadAdminCap() })

onMounted(async () => {
  await Promise.all([loadMembers(), loadMinyanim(), loadAdminCap()])
})

// ===== Member actions (gated per row's minyan) =====

function fullName(m: Member): string {
  return [m.firstName, m.lastName].filter(Boolean).join(' ').trim() || m.userName || '—'
}

const myActiveMinyanId = computed(() => session.effectiveAdminMinyanId)
function isCrossMinyan(m: Member): boolean {
  return m.minyanId != null && myActiveMinyanId.value != null && m.minyanId !== myActiveMinyanId.value
}

function canPromote(m: Member): boolean {
  if (m.role === 'admin' || m.role === 'rabbi') return false
  return m.minyanId != null && can('PROMOTE_ADMIN', { kind: 'minyan', id: m.minyanId })
}
function canDemote(m: Member): boolean {
  if (m.role !== 'admin') return false
  return m.minyanId != null && can('DEMOTE_ADMIN', { kind: 'minyan', id: m.minyanId })
}
function canBlock(m: Member): boolean {
  return m.minyanId != null && can('BLOCK_MEMBER', { kind: 'minyan', id: m.minyanId })
}

async function promote(m: Member) {
  const note = isCrossMinyan(m)
    ? `\nNote: this member's minyan is ${m.minyanName || '—'}, different from your active minyan.`
    : ''
  if (!confirm(`Promote ${fullName(m)} to admin in ${m.minyanName || 'this minyan'}?${note}`)) return
  try {
    await api.post(`/admin/shuls/${shulId}/users/${m.userId}/role`, { role: 'admin' })
    info.value = `Promoted ${fullName(m)} to admin`
    expandedUserId.value = null
    await Promise.all([loadMembers(), loadAdminCap()])
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Promote failed'
  }
}

async function demote(m: Member) {
  const note = isCrossMinyan(m)
    ? `\nNote: this member's minyan is ${m.minyanName || '—'}, different from your active minyan.`
    : ''
  if (!confirm(`Demote ${fullName(m)} to member in ${m.minyanName || 'this minyan'}?${note}`)) return
  try {
    await api.del(`/admin/shuls/${shulId}/users/${m.userId}/role`)
    info.value = `Demoted ${fullName(m)} to member`
    expandedUserId.value = null
    await Promise.all([loadMembers(), loadAdminCap()])
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Demote failed'
  }
}

async function block(m: Member) {
  const note = isCrossMinyan(m)
    ? `\nNote: this member's minyan is ${m.minyanName || '—'}, different from your active minyan.`
    : ''
  if (!confirm(`Block ${fullName(m)}?${note}`)) return
  try {
    await api.post(`/admin/shuls/${shulId}/users/${m.userId}/block`, {})
    info.value = `Blocked ${fullName(m)}`
    expandedUserId.value = null
    await Promise.all([loadMembers(), loadAdminCap()])
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Block failed'
  }
}

async function unblock(m: Member) {
  try {
    await api.post(`/admin/shuls/${shulId}/users/${m.userId}/unblock`, {})
    info.value = `Unblocked ${fullName(m)}`
    expandedUserId.value = null
    await Promise.all([loadMembers(), loadAdminCap()])
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Unblock failed'
  }
}
</script>

<template>
  <div class="mx-auto max-w-5xl">
    <div class="mb-1 flex items-center justify-between gap-3">
      <h1 class="text-2xl font-semibold">Members &amp; invitations</h1>
      <button class="btn-primary" @click="jumpToInvite">+ Invite member</button>
    </div>
    <p class="mb-4 text-sm text-gray-500">
      Members of any minyan in your shul. Search, filter by minyan or role, click a row for details.
      Pending invitations live in the second tab.
    </p>

    <p
      v-if="adminCap"
      class="mb-4 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
    >
      Admin cap (active minyan): <strong>{{ adminCap.currentAdminCount }} / {{ adminCap.maxAdmins }}</strong>.
      Rabbi is not counted. The cap is platform-only — contact the platform owner to change it.
    </p>

    <!-- Tabs -->
    <nav class="mb-5 flex gap-1 border-b">
      <button
        type="button"
        class="border-b-2 px-3 py-2 text-sm transition-colors"
        :class="tab === 'members'
          ? 'border-blue-600 font-medium text-blue-700'
          : 'border-transparent text-gray-600 hover:text-gray-900'"
        @click="tab = 'members'"
      >
        Members <span class="ms-1 text-xs text-gray-500">({{ totalMembers }})</span>
      </button>
      <button
        type="button"
        class="border-b-2 px-3 py-2 text-sm transition-colors"
        :class="tab === 'invitations'
          ? 'border-blue-600 font-medium text-blue-700'
          : 'border-transparent text-gray-600 hover:text-gray-900'"
        @click="tab = 'invitations'"
      >
        Invitations
      </button>
    </nav>

    <p v-if="error" class="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{{ error }}</p>
    <p v-if="info" class="mb-3 rounded-lg bg-green-50 p-3 text-sm text-green-700">{{ info }}</p>

    <!-- Members tab -->
    <section v-if="tab === 'members'">
      <div class="mb-3 grid gap-2 sm:grid-cols-[1fr_auto_auto_auto]">
        <input
          v-model="search" type="search" placeholder="Search name or email…"
          class="input"
        >
        <select v-model="minyanFilter" class="input">
          <option value="all">All minyanim</option>
          <option v-for="m in minyanim" :key="m.id" :value="m.id">{{ m.name }}</option>
        </select>
        <select v-model="roleFilter" class="input">
          <option value="all">All roles</option>
          <option value="rabbi">Rabbi</option>
          <option value="admin">Admin</option>
          <option value="member">Member</option>
        </select>
        <select v-model="statusFilter" class="input">
          <option value="all">All statuses</option>
          <option value="active">Active</option>
          <option value="blocked">Blocked</option>
        </select>
      </div>

      <EmptyState v-if="!members.length" message="No members match the current filters." />

      <div v-else class="-mx-4 overflow-x-auto sm:mx-0">
        <table class="w-full text-sm">
          <thead>
            <tr class="border-b text-gray-500">
              <th class="py-2.5 text-start">Name</th>
              <th class="py-2.5 text-start">Email</th>
              <th class="py-2.5 text-start">Minyan</th>
              <th class="py-2.5 text-start">Role</th>
              <th class="py-2.5 text-start">Status</th>
              <th class="py-2.5 text-start">Joined</th>
            </tr>
          </thead>
          <tbody>
            <template v-for="m in members" :key="m.userId">
              <tr
                class="cursor-pointer border-b hover:bg-gray-50"
                :class="{ 'bg-blue-50/50': expandedUserId === m.userId, 'text-gray-500': m.status === 'blocked' }"
                @click="toggleExpanded(m.userId)"
              >
                <td class="py-2.5 font-medium">{{ fullName(m) }}</td>
                <td class="py-2.5 text-gray-700">{{ m.userEmail || '—' }}</td>
                <td class="py-2.5 text-gray-700">{{ m.minyanName || '—' }}</td>
                <td class="py-2.5">
                  <span
                    class="rounded px-2 py-0.5 text-xs"
                    :class="m.role === 'rabbi' ? 'bg-purple-100 text-purple-800'
                      : m.role === 'admin' ? 'bg-blue-100 text-blue-800'
                      : 'bg-gray-100 text-gray-700'"
                  >{{ roleLabel(m.role) }}</span>
                </td>
                <td class="py-2.5">
                  <span
                    class="rounded px-2 py-0.5 text-xs"
                    :class="m.status === 'blocked' ? 'bg-red-100 text-red-800' : 'bg-green-100 text-green-800'"
                  >{{ m.status }}</span>
                </td>
                <td class="py-2.5 text-xs text-gray-600">{{ new Date(m.createdAt).toLocaleDateString() }}</td>
              </tr>
              <!-- Detail panel -->
              <tr v-if="expandedUserId === m.userId" class="border-b bg-blue-50/30">
                <td colspan="6" class="px-3 py-4">
                  <div class="grid gap-4 sm:grid-cols-2">
                    <div>
                      <h3 class="text-xs font-medium uppercase tracking-wide text-gray-500">Profile</h3>
                      <dl class="mt-2 space-y-1 text-sm">
                        <div class="flex gap-2">
                          <dt class="w-24 text-gray-500">Name:</dt>
                          <dd>{{ fullName(m) }}</dd>
                        </div>
                        <div class="flex gap-2">
                          <dt class="w-24 text-gray-500">Email:</dt>
                          <dd>{{ m.userEmail || '—' }}</dd>
                        </div>
                        <div class="flex gap-2">
                          <dt class="w-24 text-gray-500">Phone:</dt>
                          <dd>{{ m.userPhone || '—' }}</dd>
                        </div>
                        <div class="flex gap-2">
                          <dt class="w-24 text-gray-500">Joined:</dt>
                          <dd>{{ new Date(m.createdAt).toLocaleDateString() }}</dd>
                        </div>
                      </dl>
                    </div>
                    <div>
                      <h3 class="text-xs font-medium uppercase tracking-wide text-gray-500">Membership</h3>
                      <dl class="mt-2 space-y-1 text-sm">
                        <div class="flex gap-2">
                          <dt class="w-24 text-gray-500">Minyan:</dt>
                          <dd class="font-medium">{{ m.minyanName || '—' }}</dd>
                        </div>
                        <div class="flex gap-2">
                          <dt class="w-24 text-gray-500">Role:</dt>
                          <dd>{{ roleLabel(m.role) }}</dd>
                        </div>
                        <div class="flex gap-2">
                          <dt class="w-24 text-gray-500">Status:</dt>
                          <dd>{{ m.status }}</dd>
                        </div>
                      </dl>
                    </div>
                  </div>

                  <p
                    v-if="isCrossMinyan(m)"
                    class="mt-4 rounded-md border border-amber-200 bg-amber-50 p-2 text-xs text-amber-900"
                  >
                    This member's minyan is <strong>{{ m.minyanName }}</strong>, not your active minyan.
                    Actions still apply to the row's minyan; confirm carefully.
                  </p>

                  <div class="mt-4 flex flex-wrap gap-2">
                    <button
                      v-if="canPromote(m)"
                      class="rounded bg-blue-100 px-3 py-1 text-xs text-blue-800 hover:bg-blue-200"
                      @click.stop="promote(m)"
                    >
                      Promote to admin
                    </button>
                    <button
                      v-if="canDemote(m)"
                      class="rounded bg-gray-100 px-3 py-1 text-xs text-gray-800 hover:bg-gray-200"
                      @click.stop="demote(m)"
                    >
                      Demote to member
                    </button>
                    <button
                      v-if="canBlock(m) && m.status === 'active'"
                      class="rounded bg-red-100 px-3 py-1 text-xs text-red-800 hover:bg-red-200"
                      @click.stop="block(m)"
                    >
                      Block
                    </button>
                    <button
                      v-if="canBlock(m) && m.status === 'blocked'"
                      class="rounded bg-green-100 px-3 py-1 text-xs text-green-800 hover:bg-green-200"
                      @click.stop="unblock(m)"
                    >
                      Unblock
                    </button>
                  </div>
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>

      <!-- Pagination -->
      <div v-if="totalPages > 1" class="mt-4 flex items-center justify-between text-sm text-gray-600">
        <span>{{ totalMembers }} total</span>
        <div class="flex items-center gap-2">
          <button
            class="rounded border px-2 py-1 disabled:opacity-50"
            :disabled="page === 0"
            @click="page = Math.max(0, page - 1)"
          >← Prev</button>
          <span>Page {{ page + 1 }} of {{ totalPages }}</span>
          <button
            class="rounded border px-2 py-1 disabled:opacity-50"
            :disabled="page >= totalPages - 1"
            @click="page = page + 1"
          >Next →</button>
        </div>
      </div>
    </section>

    <!-- Invitations tab -->
    <section v-else-if="tab === 'invitations'">
      <InvitationsPanel ref="invitationsPanel" />
    </section>
  </div>
</template>
