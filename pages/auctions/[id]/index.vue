<script setup lang="ts">
import type { Auction, Lot } from '~/stores/auction'

const route = useRoute()
const auctionId = computed(() => Number(route.params.id))

const session = useSessionStore()
const store = useAuctionStore()
const { currentUser } = useAuth()
const { t } = useI18n()

const config = useRuntimeConfig()
const auction = computed<Auction | null>(() => store.auction)
const lots = computed<Lot[]>(() => store.lots)

const label = useAuctionLabel(() => ({
  status: auction.value?.status ?? 'draft',
  endsAt: auction.value?.endsAt,
  eventDate: auction.value?.eventDate,
}))

const labelClass = computed(() => {
  switch (label.value.kind) {
    case 'urgent': return 'text-red-700 font-semibold'
    case 'active': return 'text-green-700 font-medium'
    case 'scheduled': return 'text-blue-700'
    case 'ended': return 'text-gray-500'
    case 'cancelled': return 'text-gray-400'
    default: return 'text-gray-600'
  }
})

const canBid = computed(() => !!session.me && auction.value?.status === 'active')

const streamUrl = computed(() =>
  auction.value && auction.value.status === 'active'
    ? `${config.public.apiBase}/auctions/${auction.value.id}/stream`
    : null,
)

useSse(() => streamUrl.value, {
  onOpen() {
    // (Re)connect resync: any bids placed while we were disconnected
    // (initial connect race, network blip, lock-screen) won't have
    // delivered an SSE event we saw, so refetch authoritative lot state.
    if (auction.value?.id) void store.refreshLots(auction.value.id)
  },
  onEvent(name, data) {
    if (name === 'lot_update' && data && typeof data === 'object') {
      store.applyLotUpdate(data as Parameters<typeof store.applyLotUpdate>[0])
    }
  },
})

async function loadAuction() {
  if (!currentUser.value) return
  if (Number.isNaN(auctionId.value)) return
  await store.selectAuction(auctionId.value)
}

onMounted(async () => {
  if (currentUser.value) await session.loadMe()
  await loadAuction()
})

watch(() => auctionId.value, () => loadAuction())

async function onBid(lotId: number, amount: number) {
  await store.placeBid(lotId, amount)
}

watch(
  () => store.toast,
  (toast) => {
    if (toast) setTimeout(() => store.clearToast(), 4000)
  },
)

const totalRaised = computed(() => {
  if (!auction.value || auction.value.status !== 'ended') return null
  return lots.value.reduce((sum, l) => sum + (l.currentBid ?? 0), 0)
})
</script>

<template>
  <div class="mx-auto max-w-2xl">
    <NuxtLink to="/" class="text-sm text-blue-600 hover:underline">← All auctions</NuxtLink>

    <AppSpinner v-if="store.loading" class="mt-6" />
    <p v-else-if="store.error" class="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
      {{ t('index.error') }}: {{ store.error }}
    </p>

    <template v-else-if="auction">
      <AuctionPresentationPanel
        class="mb-4 mt-2"
        :en="auction.auctionHeaderEn"
        :he="auction.auctionHeaderHe"
        :ru="auction.auctionHeaderRu"
      />

      <section class="mb-6 mt-2 border-b pb-4">
        <h1 class="text-2xl font-semibold">{{ auction.name }}</h1>
        <div class="mt-1 flex flex-wrap items-center gap-2 text-sm text-gray-600">
          <span v-if="auction.type" class="rounded bg-gray-100 px-1.5 py-0.5 text-xs text-gray-700">
            {{ auction.type }}
          </span>
          <span>{{ auction.eventDate }}</span>
          <span class="text-sm" :class="labelClass">· {{ label.text }}</span>
        </div>
      </section>

      <!-- Active: full bidding UI -->
      <template v-if="auction.status === 'active'">
        <h3 class="mb-3 text-xs font-medium uppercase tracking-wide text-gray-500">Aliyot</h3>
        <ul class="space-y-3">
          <LotRow
            v-for="lot in lots"
            :key="lot.id"
            :lot="lot"
            :increment="auction.increment"
            :can-bid="canBid"
            @bid="(amt) => onBid(lot.id, amt)"
          />
        </ul>
      </template>

      <!-- Ended: read-only winners -->
      <template v-else-if="auction.status === 'ended'">
        <h3 class="mb-3 text-xs font-medium uppercase tracking-wide text-gray-500">Results</h3>
        <ul class="space-y-2">
          <li v-for="lot in lots" :key="lot.id" class="rounded border bg-white p-3">
            <div class="flex items-center justify-between gap-3">
              <div>
                <div class="font-medium text-gray-900">{{ lot.titleEn || lot.aliyahName }}</div>
                <div v-if="lot.note" class="mt-0.5 text-sm italic text-gray-600">{{ lot.note }}</div>
                <div v-if="lot.currentBidderName" class="mt-0.5 text-sm text-gray-700">
                  Won by <span class="font-medium">{{ lot.currentBidderName }}</span>
                </div>
                <div v-else class="mt-0.5 text-sm text-gray-500">
                  No winning bid
                </div>
              </div>
              <div class="shrink-0 text-lg font-semibold">
                <span v-if="lot.currentBid">${{ lot.currentBid }}</span>
                <span v-else class="text-gray-400 text-sm">—</span>
              </div>
            </div>
          </li>
        </ul>
        <p v-if="totalRaised != null" class="mt-4 text-sm text-gray-700">
          Total raised: <span class="font-semibold">${{ totalRaised }}</span>
        </p>
      </template>

      <!-- Scheduled: lots preview -->
      <template v-else-if="auction.status === 'scheduled'">
        <h3 class="mb-3 text-xs font-medium uppercase tracking-wide text-gray-500">Aliyot (preview)</h3>
        <ul class="space-y-2">
          <li v-for="lot in lots" :key="lot.id" class="rounded border bg-white p-3">
            <div class="font-medium text-gray-900">{{ lot.titleEn || lot.aliyahName }}</div>
            <div v-if="lot.note" class="mt-0.5 text-sm italic text-gray-600">{{ lot.note }}</div>
            <div class="text-sm text-gray-500">Bidding hasn't opened yet.</div>
          </li>
        </ul>
      </template>

      <p v-else class="mt-4 text-sm text-gray-500">
        This auction is in {{ auction.status }} state.
      </p>

      <AuctionPresentationPanel
        class="mt-6"
        :en="auction.auctionFooterEn"
        :he="auction.auctionFooterHe"
        :ru="auction.auctionFooterRu"
      />
    </template>

    <EmptyState v-else :message="t('index.none')" />

    <Transition>
      <div
        v-if="store.toast"
        class="fixed bottom-6 end-6 z-50 rounded-lg px-4 py-3 text-white shadow-lg"
        :class="store.toast.kind === 'error' ? 'bg-red-600' : 'bg-gray-800'"
      >
        {{ store.toast.message }}
      </div>
    </Transition>
  </div>
</template>
