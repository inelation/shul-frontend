<script setup lang="ts">
type Home = {
  minyanId: number
  name: string
  shulId: number
  titleEn: string | null
  titleHe: string | null
  titleRu: string | null
  bodyEn: string | null
  bodyHe: string | null
  bodyRu: string | null
}

const route = useRoute()
const router = useRouter()
const session = useSessionStore()
const api = useApi()
const { locale } = useI18n()

const minyanId = computed(() => Number(route.params.minyanId))
const home = ref<Home | null>(null)
const error = ref<string | null>(null)

if (!session.me) await session.loadMe()
if (!session.me) {
  await router.push('/login?redirect=' + encodeURIComponent(`/m/${minyanId.value}`))
}

async function load() {
  try {
    home.value = await api.get<Home>(`/minyanim/${minyanId.value}/home`)
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Failed to load minyan home'
  }
}

// Pick the title/body in the active locale, falling back through en/he/ru.
const localizedTitle = computed(() => {
  if (!home.value) return null
  const code = (locale.value || 'en').toLowerCase()
  const pick = code.startsWith('he')
    ? home.value.titleHe
    : code.startsWith('ru')
      ? home.value.titleRu
      : home.value.titleEn
  return pick || home.value.titleEn || home.value.titleHe || home.value.titleRu || null
})
const localizedBody = computed(() => {
  if (!home.value) return null
  const code = (locale.value || 'en').toLowerCase()
  const pick = code.startsWith('he')
    ? home.value.bodyHe
    : code.startsWith('ru')
      ? home.value.bodyRu
      : home.value.bodyEn
  return pick || home.value.bodyEn || home.value.bodyHe || home.value.bodyRu || null
})

const isHebrew = computed(() => (locale.value || 'en').toLowerCase().startsWith('he'))

await load()
</script>

<template>
  <div class="mx-auto max-w-3xl px-4 py-6 sm:px-6">
    <NuxtLink to="/m" class="text-sm text-blue-600 hover:underline">← Browse minyanim</NuxtLink>

    <p v-if="error" class="mt-4 rounded bg-red-50 px-3 py-2 text-sm text-red-700">{{ error }}</p>

    <div v-if="home" class="mt-4" :dir="isHebrew ? 'rtl' : 'ltr'">
      <h1 v-if="localizedTitle" class="text-3xl font-semibold">{{ localizedTitle }}</h1>

      <div v-if="localizedBody" class="prose mt-6 whitespace-pre-wrap text-gray-800">
        {{ localizedBody }}
      </div>
      <p v-else-if="!localizedTitle" class="mt-6 text-sm text-gray-500">
        This minyan hasn't published a welcome page yet.
      </p>

      <div class="mt-8">
        <NuxtLink to="/" class="btn-primary inline-block">View upcoming auction →</NuxtLink>
      </div>
    </div>
  </div>
</template>
