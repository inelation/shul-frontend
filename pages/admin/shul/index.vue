<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: ['admin', 'shul'] })

type Shul = { id: number; name: string; timezone: string; maxShulAdmins: number; createdAt?: string | null }
type RabbiInfo = {
  userId: number
  firstName?: string | null
  lastName?: string | null
  email?: string | null
}
type PendingRabbiInvite = {
  invitationId: number
  email: string
  firstName?: string | null
  lastName?: string | null
  createdAt?: string | null
  lastSentAt?: string | null
  sendCount?: number
}
type Minyan = {
  id: number
  shulId: number
  name: string
  maxAdmins: number
  active: boolean
  createdAt?: string | null
  rabbi?: RabbiInfo | null
  pendingRabbiInvitations?: PendingRabbiInvite[]
}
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

const session = useSessionStore()
const api = useApi()
const { can } = useAuthz()

const shulId = computed<number | null>(() => session.firstShulAdminShulId)

const shul = ref<Shul | null>(null)
const minyanim = ref<Minyan[]>([])
const team = ref<AdminTeam | null>(null)
const error = ref<string | null>(null)
const result = ref<string | null>(null)

const renameDraft = ref('')
const tzDraft = ref('')

const newMinyan = ref({ name: '', maxAdmins: 2 })
const rabbiDraft = ref<Record<number, { email: string; firstName: string; lastName: string }>>({})
const newAdmin = ref({ email: '', firstName: '', lastName: '' })
const showInactiveMinyanim = ref(false)

async function loadAll() {
  if (shulId.value == null) return
  error.value = null
  try {
    const minyanimUrl = `/shul/${shulId.value}/minyanim?includeInactive=${showInactiveMinyanim.value}`
    const [s, m, t] = await Promise.all([
      api.get<Shul>(`/shul/${shulId.value}`),
      api.get<Minyan[]>(minyanimUrl),
      api.get<AdminTeam>(`/shul/${shulId.value}/admins`),
    ])
    shul.value = s
    minyanim.value = m
    team.value = t
    renameDraft.value = s.name
    tzDraft.value = s.timezone
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Failed to load shul data'
  }
}

watch(showInactiveMinyanim, () => loadAll())

async function saveSettings() {
  if (!shul.value || shulId.value == null) return
  const patch: Record<string, unknown> = {}
  if (renameDraft.value.trim() && renameDraft.value !== shul.value.name) patch.name = renameDraft.value.trim()
  if (tzDraft.value.trim() && tzDraft.value !== shul.value.timezone) patch.timezone = tzDraft.value.trim()
  if (Object.keys(patch).length === 0) return
  try {
    await api.patch<Shul>(`/shul/${shulId.value}`, patch)
    result.value = 'Saved shul settings'
    await loadAll()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Save failed'
  }
}

async function createMinyan() {
  if (!newMinyan.value.name.trim() || shulId.value == null) return
  try {
    await api.post<Minyan>(`/shul/${shulId.value}/minyanim`, {
      name: newMinyan.value.name.trim(),
      maxAdmins: newMinyan.value.maxAdmins,
    })
    newMinyan.value = { name: '', maxAdmins: 2 }
    result.value = 'Minyan created'
    await loadAll()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Create minyan failed'
  }
}

async function renameMinyan(m: Minyan) {
  const newName = prompt(`Rename minyan "${m.name}" to:`, m.name)
  if (!newName || newName.trim() === m.name) return
  try {
    await api.patch(`/shul/${shulId.value}/minyanim/${m.id}`, { name: newName.trim() })
    result.value = `Minyan ${m.id} renamed`
    await loadAll()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Rename failed'
  }
}

async function restoreMinyan(m: Minyan) {
  try {
    await api.post(`/shul/${shulId.value}/minyanim/${m.id}/restore`, {})
    result.value = `Restored minyan "${m.name}"`
    await loadAll()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Restore failed'
  }
}

async function deleteMinyan(m: Minyan) {
  if (!confirm(`Deactivate minyan "${m.name}"? Members can no longer reach it. Auctions, lots, bids, and the aliyah catalog stay intact and can be restored later.`)) return
  try {
    await api.del(`/shul/${shulId.value}/minyanim/${m.id}`)
    result.value = `Minyan "${m.name}" deactivated`
    await loadAll()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Deactivate failed'
  }
}

async function assignRabbi(m: Minyan) {
  const draft = rabbiDraft.value[m.id]
  if (!draft || !draft.email.trim()) return
  try {
    const r = await api.post<{ via: string; userId?: number; invitationId?: number; token?: string }>(
      `/shul/${shulId.value}/minyanim/${m.id}/rabbi`,
      {
        email: draft.email.trim(),
        firstName: draft.firstName.trim() || null,
        lastName: draft.lastName.trim() || null,
      },
    )
    if (r.via === 'membership') {
      result.value = `${draft.email} is now Rabbi of ${m.name}`
    } else if (r.invitationId != null) {
      // Send the email immediately so the operator doesn't have to chase a
      // separate "send" button. If sending fails, the pending row + Resend
      // button in the list below let them retry.
      try {
        await api.post(
          `/shul/${shulId.value}/minyanim/${m.id}/rabbi-invitations/${r.invitationId}/send`,
          {},
        )
        result.value = `Rabbi invitation sent to ${draft.email}`
      } catch (sendErr) {
        const msg = sendErr instanceof Error ? sendErr.message : 'send failed'
        result.value = `Rabbi invitation created for ${draft.email} but email send failed (${msg}). Use Resend below.`
      }
    }
    rabbiDraft.value[m.id] = { email: '', firstName: '', lastName: '' }
    await loadAll()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Rabbi assignment failed'
  }
}

async function demoteRabbi(m: Minyan) {
  if (!confirm(`Demote the current Rabbi of "${m.name}"?`)) return
  try {
    await api.del(`/shul/${shulId.value}/minyanim/${m.id}/rabbi`)
    result.value = `Demoted Rabbi of ${m.name}`
    await loadAll()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Demote failed'
  }
}

async function inviteShulAdmin() {
  if (!newAdmin.value.email.trim()) return
  try {
    const r = await api.post<{ via: string; userId?: number; invitationId?: number; token?: string; notified?: boolean }>(
      `/shul/${shulId.value}/admins`,
      {
        email: newAdmin.value.email.trim(),
        firstName: newAdmin.value.firstName.trim() || null,
        lastName: newAdmin.value.lastName.trim() || null,
      },
    )
    if (r.via === 'membership') {
      result.value = r.notified
        ? `${newAdmin.value.email} is now a co-shul-admin (notification email sent)`
        : `${newAdmin.value.email} is now a co-shul-admin (notification email failed; user can sign in to see the new role)`
    } else if (r.invitationId != null) {
      try {
        await api.post(`/shul/${shulId.value}/invitations/${r.invitationId}/send`, {})
        result.value = `Shul-admin invitation sent to ${newAdmin.value.email}`
      } catch (sendErr) {
        const msg = sendErr instanceof Error ? sendErr.message : 'send failed'
        result.value = `Shul-admin invitation created for ${newAdmin.value.email} but email send failed (${msg}). Use Resend below.`
      }
    }
    newAdmin.value = { email: '', firstName: '', lastName: '' }
    await loadAll()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Invite failed'
  }
}

async function removeShulAdmin(a: ShulAdmin) {
  if (!confirm(`Remove ${a.email ?? `user ${a.userId}`} from the shul-admin team?`)) return
  try {
    await api.del(`/shul/${shulId.value}/admins/${a.userId}`)
    result.value = `Removed ${a.email ?? `user ${a.userId}`}`
    await loadAll()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Remove failed'
  }
}

async function resendShulInvite(inv: PendingShulInvite) {
  try {
    await api.post(`/shul/${shulId.value}/invitations/${inv.invitationId}/send`, {})
    result.value = `Resent invitation to ${inv.email}`
    await loadAll()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Resend failed'
  }
}

async function resendRabbiInvite(m: Minyan, inv: PendingRabbiInvite) {
  try {
    await api.post(
      `/shul/${shulId.value}/minyanim/${m.id}/rabbi-invitations/${inv.invitationId}/send`,
      {},
    )
    result.value = `Resent Rabbi invitation to ${inv.email}`
    await loadAll()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Resend failed'
  }
}

function rabbiName(r: RabbiInfo): string {
  const parts = [r.firstName, r.lastName].filter(Boolean) as string[]
  return parts.length ? parts.join(' ') : (r.email ?? `user ${r.userId}`)
}

function fullName(p: ShulAdmin): string {
  const parts = [p.firstName, p.lastName].filter(Boolean) as string[]
  return parts.length ? parts.join(' ') : (p.email ?? `user ${p.userId}`)
}

function ensureRabbiDraft(id: number) {
  if (!rabbiDraft.value[id]) rabbiDraft.value[id] = { email: '', firstName: '', lastName: '' }
  return rabbiDraft.value[id]
}

await loadAll()
</script>

<template>
  <div class="mx-auto max-w-4xl">
    <h1 class="text-2xl font-semibold">Shul administration</h1>
    <p v-if="shul" class="mt-1 text-sm text-gray-500">
      {{ shul.name }} · id {{ shul.id }} · {{ shul.timezone }}
    </p>
    <p v-else-if="shulId == null" class="mt-1 text-sm text-amber-700">
      You are not a shul admin of any shul.
    </p>

    <p v-if="error" class="mt-3 rounded bg-red-50 px-3 py-2 text-sm text-red-700">{{ error }}</p>
    <p v-if="result" class="mt-3 rounded bg-green-50 px-3 py-2 text-sm text-green-700">{{ result }}</p>

    <!-- Settings -->
    <section v-if="shul" class="mt-6 rounded-lg border bg-white p-4 shadow-sm">
      <h2 class="mb-3 font-medium">Settings</h2>
      <div class="grid gap-3 sm:grid-cols-2">
        <label class="block text-sm">
          <span class="mb-1 block font-medium">Name</span>
          <input
v-model="renameDraft" class="w-full rounded border px-3 py-2"
            :disabled="!can('EDIT_SHUL_SETTINGS', { kind: 'shul', id: shulId })">
        </label>
        <label class="block text-sm">
          <span class="mb-1 block font-medium">Timezone (IANA)</span>
          <input
v-model="tzDraft" class="w-full rounded border px-3 py-2"
            :disabled="!can('EDIT_SHUL_SETTINGS', { kind: 'shul', id: shulId })">
        </label>
      </div>
      <div class="mt-3">
        <button
class="btn-primary text-sm"
          :disabled="!can('EDIT_SHUL_SETTINGS', { kind: 'shul', id: shulId }) ||
            (renameDraft === shul.name && tzDraft === shul.timezone)"
          @click="saveSettings">Save</button>
      </div>
      <p class="mt-2 text-xs text-gray-500">
        Max shul admins: {{ shul.maxShulAdmins }} (platform-only — contact the platform owner to change).
      </p>
    </section>

    <!-- Minyanim -->
    <section v-if="shul" class="mt-6 rounded-lg border bg-white p-4 shadow-sm">
      <div class="mb-3 flex items-center justify-between">
        <h2 class="font-medium">Minyanim</h2>
        <label class="flex items-center gap-2 text-xs text-gray-600">
          <input v-model="showInactiveMinyanim" type="checkbox">
          Show inactive
        </label>
      </div>

      <ul v-if="minyanim.length" class="mb-4 space-y-3">
        <li
          v-for="m in minyanim" :key="m.id"
          class="rounded border p-3"
          :class="{ 'bg-gray-50 text-gray-500': !m.active }"
        >
          <div class="flex items-center justify-between">
            <div>
              <div class="font-medium" :class="{ 'line-through': !m.active }">
                {{ m.name }}
                <span v-if="!m.active" class="ms-2 text-xs italic">(inactive)</span>
              </div>
              <div class="text-xs text-gray-500">id {{ m.id }} · max admins {{ m.maxAdmins }}</div>
            </div>
            <div class="flex gap-2">
              <template v-if="m.active">
                <button
                  class="rounded bg-gray-100 px-2 py-1 text-xs hover:bg-gray-200"
                  :disabled="!can('MANAGE_MINYAN_LIFECYCLE', { kind: 'shul', id: shulId })"
                  @click="renameMinyan(m)"
                >Rename</button>
                <button
                  class="rounded bg-red-100 px-2 py-1 text-xs text-red-800 hover:bg-red-200"
                  :disabled="!can('MANAGE_MINYAN_LIFECYCLE', { kind: 'shul', id: shulId })"
                  @click="deleteMinyan(m)"
                >Deactivate</button>
              </template>
              <button
                v-else
                class="rounded bg-green-100 px-2 py-1 text-xs text-green-800 hover:bg-green-200"
                :disabled="!can('MANAGE_MINYAN_LIFECYCLE', { kind: 'shul', id: shulId })"
                @click="restoreMinyan(m)"
              >Restore</button>
            </div>
          </div>

          <div v-if="m.active && can('ASSIGN_RABBI', { kind: 'shul', id: shulId })" class="mt-3 border-t pt-3">
            <p class="mb-2 text-xs font-medium uppercase tracking-wide text-gray-500">Rabbi</p>

            <div v-if="m.rabbi" class="mb-3 flex items-center justify-between rounded border bg-gray-50 p-2 text-sm">
              <span>
                {{ rabbiName(m.rabbi) }}
                <span class="text-xs text-gray-500">· {{ m.rabbi.email }}</span>
              </span>
              <button
                class="rounded bg-red-100 px-2 py-1 text-xs text-red-800 hover:bg-red-200"
                @click="demoteRabbi(m)"
              >Demote</button>
            </div>

            <ul v-if="m.pendingRabbiInvitations && m.pendingRabbiInvitations.length" class="mb-3 space-y-2">
              <li
                v-for="inv in m.pendingRabbiInvitations" :key="inv.invitationId"
                class="flex items-center justify-between rounded border p-2 text-sm"
              >
                <span>
                  Pending invite: {{ inv.email }}
                  <span class="text-xs text-gray-500">
                    · sent {{ inv.sendCount ?? 0 }}× · last {{ inv.lastSentAt ?? 'never' }}
                  </span>
                </span>
                <button
                  class="rounded bg-gray-100 px-2 py-1 text-xs hover:bg-gray-200"
                  @click="resendRabbiInvite(m, inv)"
                >{{ (inv.sendCount ?? 0) > 0 ? 'Resend' : 'Send' }}</button>
              </li>
            </ul>

            <div
              v-if="!m.rabbi && (!m.pendingRabbiInvitations || m.pendingRabbiInvitations.length === 0)"
              class="grid gap-2 sm:grid-cols-[2fr_1fr_1fr_auto]"
            >
              <input
                v-model="ensureRabbiDraft(m.id).email" type="email"
                class="rounded border px-3 py-2 text-sm" placeholder="rabbi@example.com"
              >
              <input
                v-model="ensureRabbiDraft(m.id).firstName"
                class="rounded border px-3 py-2 text-sm" placeholder="First name"
              >
              <input
                v-model="ensureRabbiDraft(m.id).lastName"
                class="rounded border px-3 py-2 text-sm" placeholder="Last name"
              >
              <button
                class="btn-primary text-sm"
                :disabled="!ensureRabbiDraft(m.id).email.trim()"
                @click="assignRabbi(m)"
              >Invite</button>
            </div>
          </div>
        </li>
      </ul>
      <p v-else class="mb-4 text-sm text-gray-500">
        {{ showInactiveMinyanim
          ? 'No minyanim yet — create the first one below.'
          : 'No active minyanim. Toggle “Show inactive” to view deactivated minyanim, or create a new one below.' }}
      </p>

      <form
v-if="can('MANAGE_MINYAN_LIFECYCLE', { kind: 'shul', id: shulId })"
        class="grid gap-2 sm:grid-cols-[1fr_120px_auto]" @submit.prevent="createMinyan">
        <input
v-model="newMinyan.name" class="rounded border px-3 py-2 text-sm"
          placeholder="New minyan name" required>
        <input
v-model.number="newMinyan.maxAdmins" type="number" min="0"
          class="rounded border px-3 py-2 text-sm" placeholder="Max admins">
        <button type="submit" class="btn-primary text-sm" :disabled="!newMinyan.name.trim()">
          Create minyan
        </button>
      </form>
    </section>

    <!-- Co-shul-admins -->
    <section v-if="team" class="mt-6 rounded-lg border bg-white p-4 shadow-sm">
      <h2 class="mb-1 font-medium">Shul admin team</h2>
      <p class="mb-3 text-xs text-gray-500">
        {{ team.currentCount }} active · cap {{ team.maxShulAdmins }}
      </p>

      <h3 class="mb-1 text-sm font-medium text-gray-800">Active</h3>
      <ul v-if="team.admins.length" class="mb-4 space-y-2">
        <li
v-for="a in team.admins" :key="a.userId"
          class="flex items-center justify-between rounded border p-2 text-sm">
          <span>
            {{ fullName(a) }}
            <span class="text-xs text-gray-500">· {{ a.email }}</span>
            <span v-if="a.userId === session.me?.id" class="ms-2 text-xs italic text-gray-500">(you)</span>
          </span>
          <button
            v-if="a.userId !== session.me?.id"
            class="rounded bg-red-100 px-2 py-1 text-xs text-red-800 hover:bg-red-200"
            :disabled="!can('INVITE_SHUL_ADMIN', { kind: 'shul', id: shulId })"
            @click="removeShulAdmin(a)">Remove</button>
        </li>
      </ul>
      <p v-else class="mb-4 text-sm text-gray-500">No active admins yet.</p>

      <h3 v-if="team.pendingInvitations.length" class="mb-1 text-sm font-medium text-gray-800">
        Pending invitations
      </h3>
      <ul v-if="team.pendingInvitations.length" class="mb-4 space-y-2">
        <li
v-for="inv in team.pendingInvitations" :key="inv.invitationId"
          class="flex items-center justify-between rounded border p-2 text-sm">
          <span>
            {{ inv.email }}
            <span class="text-xs text-gray-500">
              · sent {{ inv.sendCount ?? 0 }}× · last {{ inv.lastSentAt ?? 'never' }}
            </span>
          </span>
          <button
class="rounded bg-gray-100 px-2 py-1 text-xs hover:bg-gray-200"
            :disabled="!can('INVITE_SHUL_ADMIN', { kind: 'shul', id: shulId })"
            @click="resendShulInvite(inv)">{{ (inv.sendCount ?? 0) > 0 ? 'Resend' : 'Send' }}</button>
        </li>
      </ul>

      <form
v-if="can('INVITE_SHUL_ADMIN', { kind: 'shul', id: shulId })"
        class="grid gap-2 sm:grid-cols-[2fr_1fr_1fr_auto]" @submit.prevent="inviteShulAdmin">
        <input
v-model="newAdmin.email" type="email" class="rounded border px-3 py-2 text-sm"
          placeholder="newadmin@example.com" required>
        <input
v-model="newAdmin.firstName" class="rounded border px-3 py-2 text-sm"
          placeholder="First name">
        <input
v-model="newAdmin.lastName" class="rounded border px-3 py-2 text-sm"
          placeholder="Last name">
        <button type="submit" class="btn-primary text-sm" :disabled="!newAdmin.email.trim()">
          Invite
        </button>
      </form>
    </section>
  </div>
</template>
