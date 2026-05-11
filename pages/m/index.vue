<script setup lang="ts">
type DirectoryRow = { id: number; name: string; shulId: number; shulName: string }

const session = useSessionStore()
const api = useApi()
const router = useRouter()

const rows = ref<DirectoryRow[]>([])
const error = ref<string | null>(null)

if (!session.me) await session.loadMe()
if (!session.me) {
  await router.push('/login?redirect=' + encodeURIComponent('/m'))
}

async function load() {
  try {
    rows.value = await api.get<DirectoryRow[]>('/shuls/me/minyanim')
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Failed to load minyanim'
  }
}

function pick(row: DirectoryRow) {
  session.setActiveMinyan(row.id)
  return router.push(`/m/${row.id}`)
}

const grouped = computed(() => {
  const map = new Map<number, { shulName: string; rows: DirectoryRow[] }>()
  for (const r of rows.value) {
    const g = map.get(r.shulId) ?? { shulName: r.shulName, rows: [] }
    g.rows.push(r)
    map.set(r.shulId, g)
  }
  return Array.from(map.entries()).map(([shulId, g]) => ({ shulId, ...g }))
})

await load()
</script>

<template>
  <div class="mx-auto max-w-4xl px-4 py-6 sm:px-6">
    <h1 class="text-2xl font-semibold">Browse minyanim</h1>
    <p class="mt-1 text-sm text-gray-600">
      Pick a minyan to see its home page and bid on its active auction. You can bid in any
      minyan of any shul where you're a member.
    </p>

    <p v-if="error" class="mt-4 rounded bg-red-50 px-3 py-2 text-sm text-red-700">{{ error }}</p>

    <div v-if="!rows.length && !error" class="mt-6 text-sm text-gray-500">
      You're not a member of any minyan yet. Wait for an invitation, or contact your Rabbi.
    </div>

    <section v-for="g in grouped" :key="g.shulId" class="mt-6">
      <h2 class="mb-2 text-sm font-medium uppercase tracking-wide text-gray-500">
        {{ g.shulName }}
      </h2>
      <div class="grid gap-3 sm:grid-cols-2">
        <button
          v-for="r in g.rows"
          :key="r.id"
          type="button"
          class="rounded-lg border bg-white p-4 text-left shadow-sm transition hover:border-blue-400 hover:shadow"
          :class="r.id === session.activeMinyanId ? 'border-blue-500 ring-1 ring-blue-200' : ''"
          @click="pick(r)"
        >
          <div class="font-medium text-gray-900">{{ r.name }}</div>
          <div class="mt-1 text-xs text-gray-500">
            {{ r.id === session.activeMinyanId ? 'Currently active' : 'Switch to this minyan' }}
          </div>
        </button>
      </div>
    </section>
  </div>
</template>
