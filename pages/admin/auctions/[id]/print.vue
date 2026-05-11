<script setup lang="ts">
definePageMeta({ layout: false, middleware: ['admin'] })

type Auction = {
  id: number
  name: string
  status: string
  eventDate: string | null
  endsAt: string | null
}
type Lot = {
  id: number
  aliyahName: string | null
  titleEn: string | null
  titleHe: string | null
  titleRu: string | null
  currentBid: number | null
  currentBidderName: string | null
  currentBidderPhone: string | null
  currentBidderEmail: string | null
}

function lotName(l: Lot): string {
  return l.titleEn || l.aliyahName || `Lot ${l.id}`
}

const route = useRoute()
const api = useAdminApi()
const id = Number(route.params.id)

const auction = ref<Auction | null>(null)
const lots = ref<Lot[]>([])
const error = ref<string | null>(null)

async function load() {
  try {
    auction.value = await api.get<Auction>(`/auctions/${id}`)
    const res = await api.get<{ lots: Lot[] } | Lot[]>(`/auctions/${id}/lots`)
    lots.value = Array.isArray(res) ? res : (res as { lots: Lot[] }).lots
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'load failed'
  }
}

const total = computed(() => lots.value.reduce((s, l) => s + (l.currentBid ?? 0), 0))

function doPrint() { window.print() }

onMounted(async () => {
  await load()
  nextTick(() => { if (!error.value) window.print() })
})
</script>

<template>
  <div class="mx-auto max-w-3xl p-6 print:p-0">
    <AppBreadcrumb
      :items="[
        { label: 'Auctions', to: '/admin/auctions' },
        { label: auction?.name ?? 'Auction', to: `/admin/auctions/${id}` },
        { label: 'Print' },
      ]"
    />
    <div v-if="error" class="rounded bg-red-50 p-3 text-red-700">{{ error }}</div>
    <div v-else-if="auction">
      <header class="mb-4 border-b pb-2">
        <h1 class="text-2xl font-semibold">{{ auction.name }}</h1>
        <p class="text-sm text-gray-600">{{ auction.eventDate }} — status: {{ auction.status }}</p>
      </header>

      <table class="w-full text-sm">
        <thead>
          <tr class="border-b">
            <th class="py-2 text-start">Lot</th>
            <th class="py-2 text-start">Winner</th>
            <th class="py-2 text-start">Contact</th>
            <th class="py-2 text-end">Amount</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="l in lots" :key="l.id" class="border-b">
            <td class="py-2">{{ lotName(l) }}</td>
            <td class="py-2">{{ l.currentBidderName ?? '—' }}</td>
            <td class="py-2">{{ l.currentBidderPhone ?? l.currentBidderEmail ?? '' }}</td>
            <td class="py-2 text-end">{{ l.currentBid ?? 0 }}</td>
          </tr>
        </tbody>
        <tfoot>
          <tr class="font-semibold">
            <td class="py-2" colspan="3">Total</td>
            <td class="py-2 text-end">{{ total }}</td>
          </tr>
        </tfoot>
      </table>

      <button class="mt-6 rounded bg-blue-600 px-3 py-1 text-white print:hidden" @click="doPrint">Print / Save PDF</button>
    </div>
  </div>
</template>
