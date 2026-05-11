<script setup lang="ts">
import { redirectDiag } from '~/plugins/firebase.client'

const { signInWithGoogle, currentUser } = useAuth()
const session = useSessionStore()
const route = useRoute()

const busy = ref(false)
const error = ref<string | null>(null)

const showDebug = computed(() => 'debug' in route.query)
const pageOrigin = import.meta.client ? window.location.origin : 'ssr'
// Mirror the rewrite useApi.ts performs so the panel shows where requests
// actually go, not just the raw env value.
const resolvedApiBase = computed(() => {
  const raw = useRuntimeConfig().public.apiBase as string
  if (!import.meta.client) return raw
  try {
    const u = new URL(raw)
    if ((u.hostname === 'localhost' || u.hostname === '127.0.0.1')
        && window.location.hostname !== u.hostname) {
      u.hostname = window.location.hostname
      return u.toString().replace(/\/$/, '')
    }
  } catch { /* ignore */ }
  return raw
})

watchEffect(async () => {
  if (currentUser.value) {
    await session.loadMe()
    if (session.me) {
      await navigateTo('/')
    } else if (session.error) {
      // /me rejected (no invitation, suspended, expired). The session store
      // already signed out of Firebase to converge state — surface the error
      // here so the user sees why instead of an unexplained sign-in prompt.
      error.value = session.error
    }
  }
})

async function doGoogle() {
  error.value = null
  busy.value = true
  try {
    await signInWithGoogle()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Google sign-in failed'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="mx-auto max-w-md">
    <h1 class="mb-6 text-2xl font-semibold">{{ $t('login.heading') }}</h1>

    <button type="button" :disabled="busy" class="btn-primary w-full" @click="doGoogle">
      {{ $t('login.google') }}
    </button>

    <p class="mt-4 text-xs text-gray-500">
      Access is invite-only. Sign in with the Google account whose email was invited.
    </p>

    <p v-if="error" class="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{{ error }}</p>

    <div v-if="showDebug" class="mt-6 break-words rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
      <div class="font-semibold">debug</div>
      <div>redirect: {{ redirectDiag.state }} {{ redirectDiag.detail || '' }}</div>
      <div>currentUser: {{ currentUser?.uid || 'null' }}</div>
      <div>session.me: {{ session.me ? 'loaded' : 'null' }}</div>
      <div>session.error: {{ session.error || 'null' }}</div>
      <div>apiBase (env): {{ $config.public.apiBase }}</div>
      <div>apiBase (resolved): {{ resolvedApiBase }}</div>
      <div>origin: {{ pageOrigin }}</div>
    </div>
  </div>
</template>
