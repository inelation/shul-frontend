<script setup lang="ts">
const session = useSessionStore()
if (!session.me) await session.loadMe()

const form = reactive({
  firstName: session.me?.firstName ?? '',
  lastName: session.me?.lastName ?? '',
})
const saving = ref(false)
const saved = ref(false)
const error = ref<string | null>(null)

async function save() {
  saving.value = true
  saved.value = false
  error.value = null
  try {
    await session.updateProfile(form)
    saved.value = true
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'save failed'
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="mx-auto max-w-md">
    <h1 class="mb-6 text-2xl font-semibold">{{ $t('nav.profile') }}</h1>

    <div v-if="!session.me" class="text-gray-500">
      <NuxtLink to="/login" class="text-blue-600 hover:underline">Sign in</NuxtLink> to view your profile.
      <p v-if="session.error" class="mt-2 text-sm text-red-600">{{ session.error }}</p>
    </div>

    <form v-else class="space-y-4" @submit.prevent="save">
      <label class="block text-sm font-medium text-gray-700">
        First name
        <input v-model="form.firstName" class="input mt-1">
      </label>
      <label class="block text-sm font-medium text-gray-700">
        Last name
        <input v-model="form.lastName" class="input mt-1">
      </label>

      <div>
        <p class="text-sm font-medium text-gray-700">Email</p>
        <p class="mt-1 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-700">
          {{ session.me.email || '—' }}
        </p>
        <p class="mt-1 text-xs text-gray-500">
          Linked to your Google account. Contact an admin to change.
        </p>
      </div>

      <div class="flex items-center gap-3">
        <button type="submit" :disabled="saving" class="btn-primary">
          {{ saving ? 'Saving…' : 'Save' }}
        </button>
        <p v-if="saved" class="text-sm text-green-600">Saved.</p>
        <p v-if="error" class="text-sm text-red-600">{{ error }}</p>
      </div>
    </form>
  </div>
</template>
