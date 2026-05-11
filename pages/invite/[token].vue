<script setup lang="ts">
const route = useRoute()
const api = useApi()
const { currentUser, signOut } = useAuth()
const sessionStore = useSessionStore()
const token = String(route.params.token)

const loading = ref(true)
const ok = ref(false)
const message = ref('')
const invitedEmail = ref('')
const switching = ref(false)

const currentEmail = computed(() => currentUser.value?.email ?? '')
const sameAccount = computed(() =>
  !!currentEmail.value
  && !!invitedEmail.value
  && currentEmail.value.toLowerCase() === invitedEmail.value.toLowerCase(),
)
const differentAccount = computed(() =>
  !!currentEmail.value && !!invitedEmail.value && !sameAccount.value,
)

onMounted(async () => {
  try {
    const res = await api.post<{
      ok: boolean
      validated?: boolean
      email?: string
      message?: string
      error?: string
    }>('/invitations/validate-token', { token })
    ok.value = !!res.ok
    invitedEmail.value = res.email ?? ''
    message.value = res.message ?? res.error ?? ''
  } catch (e) {
    ok.value = false
    message.value = e instanceof Error ? e.message : 'validation failed'
  } finally {
    loading.value = false
  }
})

async function switchAccount() {
  switching.value = true
  try {
    sessionStore.clear()
    await signOut()
    await navigateTo('/login', { replace: true })
  } finally {
    switching.value = false
  }
}
</script>

<template>
  <div class="mx-auto max-w-md">
    <h1 class="mb-4 text-2xl font-semibold">Invitation</h1>

    <AppSpinner v-if="loading">Validating…</AppSpinner>

    <div v-else-if="ok" class="space-y-3">
      <div class="rounded-lg bg-green-50 p-3 text-sm text-green-800">
        {{ message || 'Invitation validated.' }}
      </div>
      <p v-if="invitedEmail" class="text-sm">
        Sign in with: <strong>{{ invitedEmail }}</strong>
      </p>

      <!-- Already signed in as the invited email — just continue. -->
      <template v-if="sameAccount">
        <p class="rounded-lg bg-blue-50 p-3 text-sm text-blue-800">
          You're already signed in as <strong>{{ currentEmail }}</strong>.
        </p>
        <NuxtLink to="/" class="btn-primary">Continue</NuxtLink>
      </template>

      <!-- Signed in as a DIFFERENT user — must sign out first. -->
      <template v-else-if="differentAccount">
        <p class="rounded-lg bg-yellow-50 p-3 text-sm text-yellow-800">
          You're currently signed in as <strong>{{ currentEmail }}</strong>.
          To accept this invitation, sign out and sign back in with
          <strong>{{ invitedEmail }}</strong>.
        </p>
        <button
          type="button"
          class="btn-primary w-full"
          :disabled="switching"
          @click="switchAccount"
        >
          {{ switching ? 'Signing out…' : `Sign out and sign in as ${invitedEmail}` }}
        </button>
      </template>

      <!-- Not signed in at all. -->
      <template v-else>
        <NuxtLink to="/login" class="btn-primary">Sign in</NuxtLink>
      </template>
    </div>

    <div v-else class="rounded-lg bg-red-50 p-3 text-sm text-red-700">
      {{ message || 'Invalid invitation' }}
    </div>
  </div>
</template>
