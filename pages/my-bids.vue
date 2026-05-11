<script setup lang="ts">
type MyBid = {
  id: number
  amount: number
  createdAt: string
  lotId: number
  lotTitle: string
  auctionId: number
  auctionName: string
  auctionStatus: string
  auctionEndsAt: string | null
  isCurrentHighBid: boolean
}

// Retraction is allowed only while the auction is *truly* active: status
// must be 'active' AND the deadline must be in the future. The status flip
// to 'ended' is done by AuctionScheduler once a minute, so during that gap
// the row may still read 'active' but the deadline is past — the backend
// already rejects retraction here, this just hides the button.
function canRetract(b: MyBid): boolean {
  if (!b.isCurrentHighBid) return false
  if (b.auctionStatus !== 'active') return false
  if (b.auctionEndsAt && Date.now() >= Date.parse(b.auctionEndsAt)) return false
  return true
}

const session = useSessionStore()
if (!session.me) await session.loadMe()

const api = useApi()
const bids = ref<MyBid[]>([])
const error = ref<string | null>(null)

async function load() {
  try {
    bids.value = await api.get<MyBid[]>('/me/bids')
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'load failed'
  }
}

async function retract(id: number) {
  if (!confirm('Retract this bid?')) return
  try {
    await api.del(`/bids/${id}`)
    await load()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'retract failed'
  }
}

onMounted(load)
</script>

<template>
  <div class="mx-auto max-w-3xl">
    <h1 class="mb-4 text-2xl font-semibold">My bids</h1>

    <div v-if="error" class="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{{ error }}</div>
    <EmptyState v-if="!bids.length" message="No bids yet." />

    <template v-else>
      <!-- Mobile cards -->
      <div class="space-y-3 sm:hidden">
        <div v-for="b in bids" :key="b.id" class="rounded-lg border bg-white p-4">
          <div class="flex items-center justify-between gap-2">
            <span class="font-medium">{{ b.lotTitle }}</span>
            <span
              class="shrink-0 rounded px-2 py-0.5 text-xs"
              :class="b.isCurrentHighBid ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-700'"
            >
              {{ b.isCurrentHighBid ? 'high bid' : b.auctionStatus }}
            </span>
          </div>
          <div class="mt-1 text-sm text-gray-500">{{ b.auctionName }}</div>
          <div class="mt-3 flex items-center justify-between">
            <span class="text-lg font-semibold">${{ b.amount }}</span>
            <button
              v-if="canRetract(b)"
              class="btn-danger text-xs"
              @click="retract(b.id)"
            >
              Retract
            </button>
          </div>
        </div>
      </div>

      <!-- Desktop table -->
      <div class="hidden overflow-x-auto sm:block">
        <table class="w-full text-sm">
          <thead>
            <tr class="border-b text-gray-500">
              <th class="py-2.5 text-start">Auction</th>
              <th class="py-2.5 text-start">Lot</th>
              <th class="py-2.5 text-end">Amount</th>
              <th class="py-2.5 text-start">Status</th>
              <th class="py-2.5" />
            </tr>
          </thead>
          <tbody>
            <tr v-for="b in bids" :key="b.id" class="border-b hover:bg-gray-50">
              <td class="py-2.5">{{ b.auctionName }}</td>
              <td class="py-2.5">{{ b.lotTitle }}</td>
              <td class="py-2.5 text-end">${{ b.amount }}</td>
              <td class="py-2.5">
                <span
                  class="rounded px-2 py-0.5 text-xs"
                  :class="b.isCurrentHighBid ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-700'"
                >
                  {{ b.isCurrentHighBid ? 'high bid' : b.auctionStatus }}
                </span>
              </td>
              <td class="py-2.5 text-end">
                <button
                  v-if="canRetract(b)"
                  class="btn-danger text-xs"
                  @click="retract(b.id)"
                >
                  Retract
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
  </div>
</template>
