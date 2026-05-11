<script setup lang="ts">
import type { Auction, Lot } from '~/stores/auction'

type AuctionRow = {
  id: number
  name?: string | null
  type?: string | null
  status: string
  eventDate?: string | null
  endsAt?: string | null
  shulId?: number
  minyanId?: number | null
  lotCount?: number | null
  totalCurrentBids?: number | null
  totalRaised?: number | null
}
type RelevantBuckets = {
  active: AuctionRow[]
  recentlyEnded: AuctionRow[]
  upcoming: AuctionRow[]
  lookbackDays?: number
  lookaheadDays?: number
}

const { t } = useI18n()
const { currentUser } = useAuth()
const session = useSessionStore()
const store = useAuctionStore()
const config = useRuntimeConfig()

const buckets = ref<RelevantBuckets>({ active: [], recentlyEnded: [], upcoming: [] })
const loading = ref(false)
const error = ref<string | null>(null)

type Tab = 'active' | 'recentlyEnded' | 'upcoming'
const tab = ref<Tab>('active')

// Plain members see only the live auction — no browsing nav. Admins, rabbis,
// shul admins, and platform owners get the full Recently-ended / Upcoming
// tabs so they can scan the bucket for operational purposes.
const canBrowse = computed(
  () => session.isAdmin || session.isShulAdmin || session.isPlatformOwner,
)

// When viewing the active tab, the auction store holds the selected
// auction (default: first in the bucket). Sub-picker only shows when
// there are multiple actives.
const selectedActiveId = ref<number | null>(null)

async function loadRelevant() {
  if (!currentUser.value) {
    buckets.value = { active: [], recentlyEnded: [], upcoming: [] }
    return
  }
  loading.value = true
  error.value = null
  try {
    const api = useApi()
    buckets.value = await api.get<RelevantBuckets>('/auctions/relevant')
  } catch (e) {
    error.value = e instanceof Error ? e.message : t('index.error')
  } finally {
    loading.value = false
  }
}

onMounted(async () => {
  if (currentUser.value) await session.loadMe()
  await loadRelevant()
})

watch(
  () => currentUser.value,
  async (u) => {
    if (u) {
      await session.loadMe()
      await loadRelevant()
    } else {
      session.clear()
      buckets.value = { active: [], recentlyEnded: [], upcoming: [] }
    }
  },
)

watch(() => session.effectiveMinyanId, () => loadRelevant())

// If active is empty but other buckets aren't, default to the first non-empty
// tab so an admin/rabbi browser lands on something meaningful. Members are
// pinned to 'active' regardless — they don't get the browsing affordance.
watch(
  () => buckets.value,
  (b) => {
    if (canBrowse.value && b.active.length === 0) {
      if (b.upcoming.length > 0) tab.value = 'upcoming'
      else if (b.recentlyEnded.length > 0) tab.value = 'recentlyEnded'
    }
    // Auto-select the first active for inline rendering.
    if (b.active.length > 0) {
      const stillValid = selectedActiveId.value
        && b.active.some(a => a.id === selectedActiveId.value)
      if (!stillValid) selectedActiveId.value = b.active[0].id
    } else {
      selectedActiveId.value = null
    }
  },
  { deep: true },
)

// Members are pinned to the active tab. If their role drops mid-session
// (e.g. /me reload after a demote), snap them back to active.
watch(canBrowse, (cb) => {
  if (!cb) tab.value = 'active'
})

// Load the inline auction whenever the selected id changes (or the user
// opens the active tab for the first time). Always re-fetch — the Pinia
// store survives route changes, and a same-id snapshot may be stale (status
// changed by an admin, lot bid retracted from /my-bids, etc.).
watch(
  [() => selectedActiveId.value, tab],
  async ([id, t]) => {
    if (t !== 'active' || id == null) return
    await store.selectAuction(id)
  },
  { immediate: true },
)

// SSE for the inline live auction. Re-binds whenever the selected id changes.
const inlineAuction = computed<Auction | null>(() => store.auction)
const inlineLots = computed<Lot[]>(() => store.lots)
const streamUrl = computed(() =>
  tab.value === 'active' && inlineAuction.value?.status === 'active'
    ? `${config.public.apiBase}/auctions/${inlineAuction.value.id}/stream`
    : null,
)
useSse(() => streamUrl.value, {
  onOpen() {
    // Resync after every (re)connect — see comment in
    // pages/auctions/[id]/index.vue.
    if (inlineAuction.value?.id) void store.refreshLots(inlineAuction.value.id)
  },
  onEvent(name, data) {
    if (name === 'lot_update' && data && typeof data === 'object') {
      store.applyLotUpdate(data as Parameters<typeof store.applyLotUpdate>[0])
    }
  },
})

const inlineLabel = useAuctionLabel(() => ({
  status: inlineAuction.value?.status ?? 'draft',
  endsAt: inlineAuction.value?.endsAt,
  eventDate: inlineAuction.value?.eventDate,
}))
const inlineLabelClass = computed(() => {
  switch (inlineLabel.value.kind) {
    case 'urgent': return 'text-red-700 font-semibold'
    case 'active': return 'text-green-700 font-medium'
    case 'scheduled': return 'text-blue-700'
    case 'ended': return 'text-gray-500'
    case 'cancelled': return 'text-gray-400'
    default: return 'text-gray-600'
  }
})

const canBid = computed(() => !!session.me && inlineAuction.value?.status === 'active')

async function onBid(lotId: number, amount: number) {
  await store.placeBid(lotId, amount)
}

watch(
  () => store.toast,
  (toast) => {
    if (toast) setTimeout(() => store.clearToast(), 4000)
  },
)

const tabs: { key: Tab; label: string }[] = [
  { key: 'active', label: 'Active' },
  { key: 'recentlyEnded', label: 'Recently ended' },
  { key: 'upcoming', label: 'Upcoming' },
]
function bucketCount(key: Tab): number {
  return buckets.value[key]?.length ?? 0
}
</script>

<template>
  <div class="mx-auto max-w-3xl">
    <MinyanSwitcher
      v-if="session.me && session.me.minyanIds.length > 1"
      :minyan-ids="session.me.minyanIds"
      :active-id="session.effectiveMinyanId"
      @select="session.setActiveMinyan"
    />

    <AppSpinner v-if="loading" />
    <p v-else-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-red-700">
      {{ t('index.error') }}: {{ error }}
    </p>

    <template v-else>
      <!-- Tabs (admin/rabbi browsing affordance) -->
      <nav v-if="canBrowse" class="mb-5 flex gap-1 border-b">
        <button
          v-for="ti in tabs" :key="ti.key"
          type="button"
          class="border-b-2 px-3 py-2 text-sm transition-colors"
          :class="tab === ti.key
            ? 'border-blue-600 font-medium text-blue-700'
            : 'border-transparent text-gray-600 hover:text-gray-900'"
          @click="tab = ti.key"
        >
          {{ ti.label }}
          <span class="ms-1 text-xs text-gray-500">({{ bucketCount(ti.key) }})</span>
        </button>
      </nav>

      <!-- Active tab: render the live auction inline (no card click needed) -->
      <section v-if="tab === 'active'">
        <EmptyState v-if="buckets.active.length === 0" :message="t('index.none')" />

        <template v-else>
          <!-- Sub-picker only when more than one active auction is in scope -->
          <div v-if="buckets.active.length > 1" class="mb-4 flex flex-wrap gap-2">
            <button
              v-for="a in buckets.active" :key="a.id"
              type="button"
              class="rounded-full border px-3 py-1 text-xs transition-colors"
              :class="selectedActiveId === a.id
                ? 'border-blue-600 bg-blue-50 text-blue-700'
                : 'border-gray-200 text-gray-700 hover:border-gray-300'"
              @click="selectedActiveId = a.id"
            >
              {{ a.name || a.eventDate || `#${a.id}` }}
            </button>
          </div>

          <AppSpinner v-if="store.loading" />
          <p v-else-if="store.error" class="rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {{ t('index.error') }}: {{ store.error }}
          </p>
          <template v-else-if="inlineAuction">
            <AuctionPresentationPanel
              class="mb-4"
              :en="inlineAuction.auctionHeaderEn"
              :he="inlineAuction.auctionHeaderHe"
              :ru="inlineAuction.auctionHeaderRu"
            />

            <header class="mb-5 border-b pb-4">
              <h1 class="text-2xl font-semibold">{{ inlineAuction.name }}</h1>
              <div class="mt-1 flex flex-wrap items-center gap-2 text-sm text-gray-600">
                <span v-if="inlineAuction.type" class="rounded bg-gray-100 px-1.5 py-0.5 text-xs text-gray-700">
                  {{ inlineAuction.type }}
                </span>
                <span>{{ inlineAuction.eventDate }}</span>
                <span class="text-sm" :class="inlineLabelClass">· {{ inlineLabel.text }}</span>
              </div>
            </header>

            <h3 class="mb-3 text-xs font-medium uppercase tracking-wide text-gray-500">Aliyot</h3>
            <ul class="space-y-3">
              <LotRow
                v-for="lot in inlineLots"
                :key="lot.id"
                :lot="lot"
                :increment="inlineAuction.increment"
                :can-bid="canBid"
                @bid="(amt) => onBid(lot.id, amt)"
              />
            </ul>

            <AuctionPresentationPanel
              class="mt-6"
              :en="inlineAuction.auctionFooterEn"
              :he="inlineAuction.auctionFooterHe"
              :ru="inlineAuction.auctionFooterRu"
            />
          </template>
        </template>
      </section>

      <!-- Recently ended: cards (clickable into the read-only detail page) -->
      <section v-else-if="tab === 'recentlyEnded'">
        <EmptyState v-if="buckets.recentlyEnded.length === 0" :message="t('index.none')" />
        <div v-else class="grid gap-3 sm:grid-cols-2">
          <AuctionCard v-for="a in buckets.recentlyEnded" :key="a.id" v-bind="a" />
        </div>
      </section>

      <!-- Upcoming: cards (preview detail) -->
      <section v-else-if="tab === 'upcoming'">
        <EmptyState v-if="buckets.upcoming.length === 0" :message="t('index.none')" />
        <div v-else class="grid gap-3 sm:grid-cols-2">
          <AuctionCard v-for="a in buckets.upcoming" :key="a.id" v-bind="a" />
        </div>
      </section>
    </template>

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
