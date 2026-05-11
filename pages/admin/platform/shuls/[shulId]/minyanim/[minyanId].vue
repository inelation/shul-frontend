<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: ['admin', 'platform'] })

type Minyan = { id: number; shulId: number; name: string; maxAdmins: number; createdAt?: string | null }
type Invitation = {
  id: number
  email: string
  firstName: string | null
  lastName: string | null
  status: string
  createdAt: string | null
  lastSentAt: string | null
  sendCount: number
  expiresAt: string | null
  roleOnClaim: string
}

const route = useRoute()
const router = useRouter()
const shulId = Number(route.params.shulId)
const minyanId = Number(route.params.minyanId)
const api = useApi()

const minyan = ref<Minyan | null>(null)
const error = ref<string | null>(null)
const result = ref<string | null>(null)
const nameDraft = ref('')
const maxAdminsDraft = ref(2)

const rabbiDraft = ref({ email: '', firstName: '', lastName: '' })
const submitting = ref(false)
const invitations = ref<Invitation[]>([])
const inviteBusy = ref<Record<number, boolean>>({})

async function load() {
  error.value = null
  try {
    const [list, inviteList] = await Promise.all([
      api.get<Minyan[]>(`/platform/shuls/${shulId}/minyanim`),
      api.get<Invitation[]>(`/platform/minyanim/${minyanId}/invitations`),
    ])
    minyan.value = list.find((m) => m.id === minyanId) ?? null
    if (!minyan.value) {
      error.value = 'Minyan not found in this shul'
      return
    }
    nameDraft.value = minyan.value.name
    maxAdminsDraft.value = minyan.value.maxAdmins
    invitations.value = inviteList
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Failed to load minyan'
  }
}

async function saveSettings() {
  if (!minyan.value) return
  const patch: Record<string, unknown> = {}
  if (nameDraft.value.trim() && nameDraft.value !== minyan.value.name) patch.name = nameDraft.value.trim()
  if (maxAdminsDraft.value !== minyan.value.maxAdmins) patch.maxAdmins = maxAdminsDraft.value
  if (Object.keys(patch).length === 0) return
  try {
    await api.patch<Minyan>(`/platform/shuls/${shulId}/minyanim/${minyanId}`, patch)
    result.value = 'Saved'
    await load()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Save failed'
  }
}

async function deleteMinyan() {
  if (!confirm(`Deactivate minyan "${minyan.value?.name}"? Members can no longer reach it. Auctions, lots, bids, memberships, and the aliyah catalog stay intact and can be restored later from the shul-admin minyan list.`)) return
  try {
    await api.del(`/platform/shuls/${shulId}/minyanim/${minyanId}`)
    await router.push(`/admin/platform/shuls/${shulId}`)
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Deactivate failed'
  }
}

async function assignRabbi() {
  const email = rabbiDraft.value.email.trim()
  if (!email) return
  submitting.value = true
  error.value = null
  result.value = null
  try {
    const r = await api.post<{ via: string; userId?: number; invitationId?: number; token?: string }>(
      `/platform/minyanim/${minyanId}/rabbi`,
      {
        email,
        firstName: rabbiDraft.value.firstName.trim() || null,
        lastName: rabbiDraft.value.lastName.trim() || null,
      },
    )
    if (r.via === 'membership') {
      result.value = `Existing user ${email} is now Rabbi (user id ${r.userId}).`
    } else {
      result.value = `Invitation created for ${email}. Use Send/Resend in the pending invitations list.`
    }
    rabbiDraft.value = { email: '', firstName: '', lastName: '' }
    await load()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Rabbi assignment failed'
  } finally {
    submitting.value = false
  }
}

async function demoteRabbi() {
  if (!confirm('Demote the current Rabbi of this minyan back to "member"?')) return
  try {
    const r = await api.del<{ ok: boolean; userId: number }>(`/platform/minyanim/${minyanId}/rabbi`)
    result.value = `Demoted user ${r.userId} from Rabbi.`
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Demote failed'
  }
}

function fullName(i: Invitation): string {
  return [i.firstName, i.lastName].filter(Boolean).join(' ')
}

async function sendInvitation(invitationId: number) {
  inviteBusy.value[invitationId] = true
  error.value = null
  result.value = null
  try {
    await api.post(`/platform/invitations/${invitationId}/send`, {})
    result.value = 'Invitation email sent.'
    await load()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Send failed'
  } finally {
    inviteBusy.value[invitationId] = false
  }
}

async function deleteInvitation(invitationId: number) {
  if (!confirm('Delete this invitation? Allowed only before first send.')) return
  inviteBusy.value[invitationId] = true
  error.value = null
  result.value = null
  try {
    await api.del(`/platform/invitations/${invitationId}`)
    result.value = 'Invitation deleted.'
    await load()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Delete failed'
  } finally {
    inviteBusy.value[invitationId] = false
  }
}

await load()
</script>

<template>
  <div class="mx-auto max-w-4xl">
    <NuxtLink :to="`/admin/platform/shuls/${shulId}`" class="text-sm text-blue-600 hover:underline">← Shul</NuxtLink>

    <div v-if="!minyan" class="mt-4 text-sm text-red-700">{{ error || 'Loading…' }}</div>
    <div v-else>
      <h1 class="mt-2 text-2xl font-semibold">{{ minyan.name }}</h1>
      <div class="text-sm text-gray-500">minyan id {{ minyan.id }} · shul {{ shulId }}</div>

      <p v-if="error" class="mt-3 rounded bg-red-50 px-3 py-2 text-sm text-red-700">{{ error }}</p>
      <p v-if="result" class="mt-3 rounded bg-green-50 px-3 py-2 text-sm text-green-700">{{ result }}</p>

      <section class="mt-6 rounded-lg border bg-white p-4 shadow-sm">
        <h2 class="mb-3 font-medium">Settings (platform-only)</h2>
        <div class="grid gap-3 sm:grid-cols-2">
          <label class="block text-sm">
            <span class="mb-1 block font-medium">Name</span>
            <input v-model="nameDraft" class="w-full rounded border px-3 py-2" >
          </label>
          <label class="block text-sm">
            <span class="mb-1 block font-medium">Max admins (Rabbi not counted)</span>
            <input v-model.number="maxAdminsDraft" type="number" min="0" class="w-full rounded border px-3 py-2" >
          </label>
        </div>
        <div class="mt-3">
          <button class="btn-primary text-sm" @click="saveSettings">Save</button>
        </div>
      </section>

      <section class="mt-6 rounded-lg border bg-white p-4 shadow-sm">
        <h2 class="mb-3 font-medium">Rabbi assignment</h2>
        <p class="mb-3 text-sm text-gray-600">
          Assigning by email of an existing user creates the membership immediately.
          Otherwise a Rabbi-typed invitation is generated; the recipient becomes
          Rabbi on first sign-in.
        </p>
        <form class="grid gap-2 sm:grid-cols-[2fr_1fr_1fr_auto]" @submit.prevent="assignRabbi">
          <input
            v-model="rabbiDraft.email"
            type="email"
            class="rounded border px-3 py-2 text-sm"
            placeholder="rabbi@example.com"
            required
          >
          <input v-model="rabbiDraft.firstName" class="rounded border px-3 py-2 text-sm" placeholder="First name (optional)" >
          <input v-model="rabbiDraft.lastName" class="rounded border px-3 py-2 text-sm" placeholder="Last name (optional)" >
          <button type="submit" class="btn-primary text-sm" :disabled="submitting || !rabbiDraft.email.trim()">
            {{ submitting ? 'Assigning…' : 'Assign' }}
          </button>
        </form>
        <div class="mt-3">
          <button class="btn-secondary text-sm" @click="demoteRabbi">Demote current Rabbi</button>
        </div>
      </section>

      <section class="mt-6 rounded-lg border bg-white p-4 shadow-sm">
        <h2 class="mb-3 font-medium">Pending Rabbi invitations</h2>
        <p class="mb-3 text-sm text-gray-600">
          Invitations are created unsent. Use Send/Resend explicitly. Delete is only allowed before first send.
        </p>
        <div v-if="!invitations.length" class="text-sm text-gray-500">No invitations for this minyan.</div>
        <div v-else class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="border-b text-gray-500">
                <th class="py-2.5 text-start">Email</th>
                <th class="py-2.5 text-start">Name</th>
                <th class="py-2.5 text-start">Status</th>
                <th class="py-2.5 text-start">Sent</th>
                <th class="py-2.5 text-start">Created</th>
                <th class="py-2.5 text-end">Actions</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="i in invitations" :key="i.id" class="border-b">
                <td class="py-2.5">{{ i.email }}</td>
                <td class="py-2.5 text-gray-700">{{ fullName(i) || '—' }}</td>
                <td class="py-2.5">{{ i.status }}</td>
                <td class="py-2.5 text-gray-600">
                  <span v-if="i.lastSentAt">{{ i.sendCount }}x</span>
                  <span v-else>unsent</span>
                </td>
                <td class="py-2.5 text-gray-600">{{ i.createdAt ? new Date(i.createdAt).toLocaleString() : '—' }}</td>
                <td class="py-2.5 text-end">
                  <button
                    class="me-2 text-xs text-blue-600 hover:underline disabled:opacity-50"
                    :disabled="inviteBusy[i.id] || i.status !== 'pending'"
                    @click="sendInvitation(i.id)"
                  >
                    {{ i.lastSentAt ? 'Resend' : 'Send' }}
                  </button>
                  <button
                    class="text-xs text-red-600 hover:underline disabled:opacity-50"
                    :disabled="inviteBusy[i.id] || i.status !== 'pending' || !!i.lastSentAt || i.sendCount > 0"
                    @click="deleteInvitation(i.id)"
                  >
                    Delete
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="mt-8 rounded-lg border border-red-200 bg-red-50 p-4">
        <h2 class="mb-2 font-medium text-red-800">Danger zone</h2>
        <button class="rounded bg-red-700 px-3 py-1.5 text-sm text-white hover:bg-red-800" @click="deleteMinyan">
          Delete minyan
        </button>
      </section>
    </div>
  </div>
</template>
