<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: ['admin', 'platform'] })

type Shul = { id: number; name: string; timezone: string; maxShulAdmins?: number; createdAt?: string | null }
type ShulAdmin = {
  userId: number
  firstName?: string | null
  lastName?: string | null
  email?: string | null
  role: string
  createdAt?: string | null
}
type PendingShulInvite = {
  invitationId: number
  email: string
  firstName?: string | null
  lastName?: string | null
  createdAt?: string | null
  lastSentAt?: string | null
  sendCount?: number
}
type AdminTeam = {
  shulId: number
  maxShulAdmins: number
  currentCount: number
  admins: ShulAdmin[]
  pendingInvitations: PendingShulInvite[]
}

const route = useRoute()
const router = useRouter()
const shulId = Number(route.params.shulId)
const api = useApi()

const shul = ref<Shul | null>(null)
const team = ref<AdminTeam | null>(null)
const error = ref<string | null>(null)
const result = ref<string | null>(null)
const loading = ref(false)

const renameDraft = ref('')
const tzDraft = ref('')
const newAdmin = ref({ email: '', firstName: '', lastName: '' })

async function load() {
  loading.value = true
  error.value = null
  try {
    const [allShuls, t] = await Promise.all([
      api.get<Shul[]>('/platform/shuls'),
      api.get<AdminTeam>(`/platform/shuls/${shulId}/admins`),
    ])
    shul.value = allShuls.find((s) => s.id === shulId) ?? null
    if (!shul.value) {
      error.value = 'Shul not found'
      return
    }
    renameDraft.value = shul.value.name
    tzDraft.value = shul.value.timezone
    team.value = t
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Failed to load shul'
  } finally {
    loading.value = false
  }
}

async function rename() {
  if (!renameDraft.value.trim() || renameDraft.value === shul.value?.name) return
  try {
    await api.patch<Shul>(`/platform/shuls/${shulId}`, { name: renameDraft.value.trim() })
    result.value = 'Shul renamed'
    await load()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Rename failed'
  }
}

async function changeTz() {
  if (!tzDraft.value.trim() || tzDraft.value === shul.value?.timezone) return
  try {
    await api.patch<Shul>(`/platform/shuls/${shulId}`, { timezone: tzDraft.value.trim() })
    result.value = 'Timezone updated'
    await load()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Timezone update failed'
  }
}

async function deleteShul() {
  if (!confirm(`Delete shul "${shul.value?.name}" and ALL its minyanim, auctions, and members? This cannot be undone.`)) return
  try {
    await api.del(`/platform/shuls/${shulId}`)
    await router.push('/admin/platform/shuls')
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Delete failed'
  }
}

async function inviteShulAdmin() {
  if (!newAdmin.value.email.trim()) return
  try {
    const r = await api.post<{ via: string; userId?: number; invitationId?: number; token?: string; notified?: boolean }>(
      `/platform/shuls/${shulId}/admins`,
      {
        email: newAdmin.value.email.trim(),
        firstName: newAdmin.value.firstName.trim() || null,
        lastName: newAdmin.value.lastName.trim() || null,
      },
    )
    if (r.via === 'membership') {
      result.value = r.notified
        ? `${newAdmin.value.email} is now a shul admin (notification email sent)`
        : `${newAdmin.value.email} is now a shul admin (notification email failed; user can sign in to see the new role)`
    } else if (r.invitationId != null) {
      try {
        await api.post(`/platform/shul-invitations/${r.invitationId}/send`, {})
        result.value = `Shul-admin invitation sent to ${newAdmin.value.email}`
      } catch (sendErr) {
        const msg = sendErr instanceof Error ? sendErr.message : 'send failed'
        result.value = `Shul-admin invitation created for ${newAdmin.value.email} but email send failed (${msg}). Use Resend below.`
      }
    }
    newAdmin.value = { email: '', firstName: '', lastName: '' }
    await load()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Invite failed'
  }
}

async function removeShulAdmin(a: ShulAdmin) {
  if (!confirm(`Remove ${a.email ?? `user ${a.userId}`} from the shul-admin team?`)) return
  try {
    await api.del(`/platform/shuls/${shulId}/admins/${a.userId}`)
    result.value = `Removed ${a.email ?? `user ${a.userId}`}`
    await load()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Remove failed'
  }
}

async function resendInvite(inv: PendingShulInvite) {
  try {
    await api.post(`/platform/shul-invitations/${inv.invitationId}/send`, {})
    result.value = `Resent invitation to ${inv.email}`
    await load()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Resend failed'
  }
}

async function revokeInvite(inv: PendingShulInvite) {
  if (!confirm(`Revoke pending invitation for ${inv.email}?`)) return
  try {
    await api.del(`/platform/shul-invitations/${inv.invitationId}`)
    result.value = `Revoked invitation for ${inv.email}`
    await load()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Revoke failed'
  }
}

function fullName(p: ShulAdmin): string {
  const parts = [p.firstName, p.lastName].filter(Boolean) as string[]
  return parts.length ? parts.join(' ') : (p.email ?? `user ${p.userId}`)
}

await load()
</script>

<template>
  <div class="mx-auto max-w-4xl">
    <NuxtLink to="/admin/platform/shuls" class="text-sm text-blue-600 hover:underline">← All shuls</NuxtLink>
    <div v-if="loading" class="mt-4 text-sm text-gray-500">Loading…</div>
    <div v-else-if="!shul" class="mt-4 text-sm text-red-700">{{ error || 'Shul not found' }}</div>
    <div v-else>
      <h1 class="mt-2 text-2xl font-semibold">{{ shul.name }}</h1>
      <div class="text-sm text-gray-500">id {{ shul.id }} · {{ shul.timezone }}</div>

      <p v-if="error" class="mt-3 rounded bg-red-50 px-3 py-2 text-sm text-red-700">{{ error }}</p>
      <p v-if="result" class="mt-3 rounded bg-green-50 px-3 py-2 text-sm text-green-700">{{ result }}</p>

      <section class="mt-6 grid gap-4 sm:grid-cols-2">
        <div class="rounded-lg border bg-white p-4 shadow-sm">
          <h2 class="mb-2 font-medium">Rename</h2>
          <div class="flex gap-2">
            <input v-model="renameDraft" class="flex-1 rounded border px-3 py-2 text-sm">
            <button class="btn-secondary text-sm" :disabled="renameDraft === shul.name" @click="rename">Save</button>
          </div>
        </div>
        <div class="rounded-lg border bg-white p-4 shadow-sm">
          <h2 class="mb-2 font-medium">Timezone</h2>
          <div class="flex gap-2">
            <input v-model="tzDraft" class="flex-1 rounded border px-3 py-2 text-sm">
            <button class="btn-secondary text-sm" :disabled="tzDraft === shul.timezone" @click="changeTz">Save</button>
          </div>
        </div>
      </section>

      <section v-if="team" class="mt-8 rounded-lg border bg-white p-4 shadow-sm">
        <h2 class="mb-1 font-medium">Shul admins</h2>
        <p class="mb-3 text-xs text-gray-500">
          {{ team.currentCount }} active · cap {{ team.maxShulAdmins }}
        </p>

        <h3 class="mb-1 text-sm font-medium text-gray-800">Active</h3>
        <ul v-if="team.admins.length" class="mb-4 space-y-2">
          <li
            v-for="a in team.admins" :key="a.userId"
            class="flex items-center justify-between rounded border p-2 text-sm"
          >
            <span>
              {{ fullName(a) }}
              <span class="text-xs text-gray-500">· {{ a.email }}</span>
            </span>
            <button
              class="rounded bg-red-100 px-2 py-1 text-xs text-red-800 hover:bg-red-200"
              @click="removeShulAdmin(a)"
            >Remove</button>
          </li>
        </ul>
        <p v-else class="mb-4 text-sm text-gray-500">No active admins yet.</p>

        <h3 v-if="team.pendingInvitations.length" class="mb-1 text-sm font-medium text-gray-800">
          Pending invitations
        </h3>
        <ul v-if="team.pendingInvitations.length" class="mb-4 space-y-2">
          <li
            v-for="inv in team.pendingInvitations" :key="inv.invitationId"
            class="flex items-center justify-between rounded border p-2 text-sm"
          >
            <span>
              {{ inv.email }}
              <span class="text-xs text-gray-500">
                · sent {{ inv.sendCount ?? 0 }}× · last {{ inv.lastSentAt ?? 'never' }}
              </span>
            </span>
            <span class="flex gap-1">
              <button
                class="rounded bg-gray-100 px-2 py-1 text-xs hover:bg-gray-200"
                @click="resendInvite(inv)"
              >{{ (inv.sendCount ?? 0) > 0 ? 'Resend' : 'Send' }}</button>
              <button
                class="rounded bg-red-100 px-2 py-1 text-xs text-red-800 hover:bg-red-200"
                @click="revokeInvite(inv)"
              >Revoke</button>
            </span>
          </li>
        </ul>

        <form
          class="grid gap-2 sm:grid-cols-[2fr_1fr_1fr_auto]"
          @submit.prevent="inviteShulAdmin"
        >
          <input
            v-model="newAdmin.email" type="email" class="rounded border px-3 py-2 text-sm"
            placeholder="newadmin@example.com" required
          >
          <input
            v-model="newAdmin.firstName" class="rounded border px-3 py-2 text-sm"
            placeholder="First name"
          >
          <input
            v-model="newAdmin.lastName" class="rounded border px-3 py-2 text-sm"
            placeholder="Last name"
          >
          <button type="submit" class="btn-primary text-sm" :disabled="!newAdmin.email.trim()">
            Invite
          </button>
        </form>
        <p class="mt-2 text-xs text-gray-500">
          Shul admins manage minyanim and Rabbi assignments inside this shul. After invite, they create their own minyanim.
        </p>
      </section>

      <section class="mt-8 rounded-lg border border-red-200 bg-red-50 p-4">
        <h2 class="mb-2 font-medium text-red-800">Danger zone</h2>
        <p class="mb-3 text-sm text-red-700">Hard-deletes the shul, all its minyanim, auctions, lots, bids, and memberships. There is no undo.</p>
        <button class="rounded bg-red-700 px-3 py-1.5 text-sm text-white hover:bg-red-800" @click="deleteShul">
          Delete shul
        </button>
      </section>
    </div>
  </div>
</template>
