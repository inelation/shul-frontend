<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: ['admin'] })

type Bidder = {
  userId: number
  name?: string | null
  email?: string | null
  phone?: string | null
}
type FinalizedBy = { userId: number; name?: string | null }
type Lot = {
  lotId: number
  aliyahName?: string | null
  titleEn?: string | null
  titleHe?: string | null
  titleRu?: string | null
  currentBid?: number | null
  currentBidAt?: string | null
  currentBidder?: Bidder | null
  isFinalized?: boolean
  finalAmount?: number | null
  finalWinnerName?: string | null
  finalWinnerUser?: Bidder | null
  finalizedAt?: string | null
  finalizedBy?: FinalizedBy | null
}
type AuctionHeader = {
  id: number
  name?: string | null
  type?: string | null
  status: string
  eventDate?: string | null
  endsAt?: string | null
  minyanId?: number | null
}
type Totals = { lotsTotal: number; raisedTotal: number; unwonCount: number }
type ResultsResponse = { auction: AuctionHeader; lots: Lot[]; totals: Totals }

type Member = {
  userId: number
  userName: string | null
  firstName: string | null
  lastName: string | null
  userEmail: string | null
  minyanName: string | null
}
type Page<T> = { content: T[]; totalElements: number }

const route = useRoute()
const auctionId = computed(() => Number(route.params.id))
const session = useSessionStore()
const { can } = useAuthz()
if (!session.me) await session.loadMe()

const api = useAdminApi()
const shulId = session.shulId

const data = ref<ResultsResponse | null>(null)
const error = ref<string | null>(null)
const editMode = ref(false)

// Per-row editor state. Each lotId maps to its in-flight draft so toggling
// edit-mode doesn't lose typed-but-unsaved input on other rows.
type Draft = {
  amount: number | null
  query: string
  winnerUserId: number | null
  // Member matches for the typeahead dropdown.
  matches: Member[]
  showMatches: boolean
  saving: boolean
  rowError: string | null
  rowOk: boolean
}
const drafts = reactive<Record<number, Draft>>({})

function ensureDraft(l: Lot): Draft {
  if (!drafts[l.lotId]) {
    drafts[l.lotId] = {
      amount: l.finalAmount ?? l.currentBid ?? null,
      query: l.finalWinnerUser?.name ?? l.finalWinnerName ?? l.currentBidder?.name ?? '',
      winnerUserId: l.finalWinnerUser?.userId ?? l.currentBidder?.userId ?? null,
      matches: [],
      showMatches: false,
      saving: false,
      rowError: null,
      rowOk: false,
    }
  }
  return drafts[l.lotId]
}

const canFinalize = computed(() => {
  if (!data.value) return false
  if (data.value.auction.status !== 'ended') return false
  return can('OVERRIDE_AUCTION_RESULT', { kind: 'minyan', id: data.value.auction.minyanId ?? undefined })
})

async function load() {
  error.value = null
  try {
    data.value = await api.get<ResultsResponse>(`/admin/auctions/${auctionId.value}/results`)
    // Drafts persist across reloads on purpose — a row the user just saved
    // keeps its "Saved." flag and inputs prefilled, so they can adjust and
    // re-PATCH if needed. Per-row state is reset by saveRow before write.
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Failed to load results'
  }
}

// ===== Winner typeahead =====
//
// Typing a name fires a debounced shul-wide member search. Picking a hit
// pins winnerUserId; leaving the box with no pinned hit becomes a guest
// (winnerName) at save-time.
const queryTimers: Record<number, ReturnType<typeof setTimeout> | undefined> = {}
function onQueryInput(lot: Lot) {
  const d = ensureDraft(lot)
  // Any free-text edit invalidates the previously-pinned member match —
  // otherwise typing past a chosen name silently keeps the wrong userId.
  d.winnerUserId = null
  d.rowError = null
  d.rowOk = false
  if (queryTimers[lot.lotId]) clearTimeout(queryTimers[lot.lotId])
  queryTimers[lot.lotId] = setTimeout(() => { void searchMembers(lot) }, 250)
}

async function searchMembers(lot: Lot) {
  const d = ensureDraft(lot)
  const q = d.query.trim()
  if (!shulId || q.length < 2) {
    d.matches = []
    d.showMatches = false
    return
  }
  try {
    const params = new URLSearchParams({ q, page: '0', pageSize: '8' })
    const res = await api.get<Page<Member>>(`/admin/shuls/${shulId}/users?${params}`)
    d.matches = res.content
    d.showMatches = res.content.length > 0
  } catch {
    d.matches = []
    d.showMatches = false
  }
}

function pickMember(lot: Lot, m: Member) {
  const d = ensureDraft(lot)
  d.winnerUserId = m.userId
  d.query = m.userName || `${m.firstName ?? ''} ${m.lastName ?? ''}`.trim() || (m.userEmail ?? '')
  d.showMatches = false
  d.rowError = null
}

function clearWinner(lot: Lot) {
  const d = ensureDraft(lot)
  d.winnerUserId = null
  d.query = ''
  d.matches = []
  d.showMatches = false
}

// Hide-on-blur with a small delay so a click on a dropdown item
// (which fires after blur) still gets a chance to land.
function hideMatchesSoon(lot: Lot) {
  setTimeout(() => { ensureDraft(lot).showMatches = false }, 150)
}

const rowSaveDisabled = (lot: Lot) => {
  const d = ensureDraft(lot)
  if (d.saving) return true
  if (!d.amount || d.amount <= 0) return true
  if (!d.query.trim() && !d.winnerUserId) return true
  return false
}

async function saveRow(lot: Lot) {
  const d = ensureDraft(lot)
  d.rowError = null
  d.rowOk = false
  if (!d.amount || d.amount <= 0) {
    d.rowError = 'Amount must be a positive number'
    return
  }
  const body: Record<string, unknown> = { amount: d.amount }
  if (d.winnerUserId) {
    body.winnerUserId = d.winnerUserId
  } else {
    const guest = d.query.trim()
    if (!guest) {
      d.rowError = 'Pick a member or type a guest name'
      return
    }
    body.winnerName = guest
  }
  d.saving = true
  try {
    await api.patch(`/admin/auctions/${auctionId.value}/lots/${lot.lotId}/finalize`, body)
    d.rowOk = true
    await load()
  } catch (e) {
    d.rowError = e instanceof Error ? e.message : 'Save failed'
  } finally {
    d.saving = false
  }
}

function csvEscape(v: unknown): string {
  if (v == null) return ''
  const s = String(v)
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`
  }
  return s
}

function exportCsv() {
  if (!data.value) return
  const rows: string[] = []
  rows.push([
    'lotId', 'aliyahName', 'titleEn', 'titleHe', 'titleRu',
    'finalAmount', 'finalWinnerUserId', 'finalWinnerName', 'finalizedAt',
    'onlineHigh', 'onlineHighBidder',
  ].join(','))
  for (const l of data.value.lots) {
    const finalWinner =
      l.finalWinnerUser?.name ?? l.finalWinnerName ?? ''
    rows.push([
      l.lotId, l.aliyahName, l.titleEn, l.titleHe, l.titleRu,
      l.finalAmount ?? '', l.finalWinnerUser?.userId ?? '', finalWinner, l.finalizedAt ?? '',
      l.currentBid ?? '', l.currentBidder?.name ?? '',
    ].map(csvEscape).join(','))
  }
  const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `auction-${auctionId.value}-results.csv`
  link.click()
  URL.revokeObjectURL(url)
}

await load()
</script>

<template>
  <div class="mx-auto max-w-4xl">
    <NuxtLink :to="`/admin/auctions/${auctionId}`" class="text-sm text-blue-600 hover:underline">
      ← Auction
    </NuxtLink>

    <p v-if="error" class="mt-4 rounded bg-red-50 px-3 py-2 text-sm text-red-700">{{ error }}</p>

    <template v-if="data">
      <div class="mt-2 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 class="text-2xl font-semibold">{{ data.auction.name }} — results</h1>
          <p class="mt-1 text-sm text-gray-500">
            <span v-if="data.auction.type" class="rounded bg-gray-100 px-1.5 py-0.5 text-xs">{{ data.auction.type }}</span>
            <span v-if="data.auction.eventDate"> · {{ data.auction.eventDate }}</span>
            · status {{ data.auction.status }}
          </p>
        </div>
        <div class="flex gap-2">
          <button
            v-if="canFinalize"
            class="text-sm"
            :class="editMode ? 'btn-primary' : 'btn-secondary'"
            @click="editMode = !editMode"
          >
            {{ editMode ? 'Done editing' : 'Edit results' }}
          </button>
          <button class="btn-secondary text-sm" @click="exportCsv">Export CSV</button>
        </div>
      </div>

      <p
        v-if="canFinalize && !editMode"
        class="mt-2 text-xs text-gray-500"
      >
        Auctions finalize offline at the shul. Click <em>Edit results</em> to enter the actual winning bids and winners.
      </p>
      <p
        v-else-if="!canFinalize && data.auction.status !== 'ended'"
        class="mt-2 text-xs text-gray-500"
      >
        Final results entry becomes available once the auction status is <code>ended</code>.
      </p>

      <section class="mt-4 grid gap-3 rounded-lg border bg-white p-4 shadow-sm sm:grid-cols-3">
        <div>
          <div class="text-xs uppercase tracking-wide text-gray-500">Lots</div>
          <div class="text-2xl font-semibold">{{ data.totals.lotsTotal }}</div>
        </div>
        <div>
          <div class="text-xs uppercase tracking-wide text-gray-500">Total raised</div>
          <div class="text-2xl font-semibold">${{ data.totals.raisedTotal }}</div>
        </div>
        <div>
          <div class="text-xs uppercase tracking-wide text-gray-500">Unwon</div>
          <div class="text-2xl font-semibold">{{ data.totals.unwonCount }}</div>
        </div>
      </section>

      <section class="mt-6">
        <h2 class="mb-2 text-xs font-medium uppercase tracking-wide text-gray-500">Lots & winners</h2>

        <ul class="divide-y rounded-lg border bg-white">
          <li
            v-for="l in data.lots"
            :key="l.lotId"
            class="px-4 py-3"
          >
            <div class="flex flex-wrap items-start justify-between gap-3">
              <div class="min-w-0">
                <div class="font-medium text-gray-900">{{ l.titleEn || l.aliyahName }}</div>
                <div class="text-xs text-gray-500">id {{ l.lotId }}</div>
              </div>

              <!-- Read-only display: finalized → Final block, else online state. -->
              <div v-if="!editMode" class="text-end">
                <template v-if="l.isFinalized">
                  <div class="text-xs font-medium uppercase tracking-wide text-green-700">Final</div>
                  <div class="text-lg font-semibold">${{ l.finalAmount }}</div>
                  <div class="text-sm text-gray-700">
                    {{ l.finalWinnerUser?.name || l.finalWinnerName }}
                    <span v-if="!l.finalWinnerUser" class="text-xs text-gray-500">(guest)</span>
                  </div>
                  <div v-if="l.finalizedBy" class="text-xs text-gray-500">
                    finalized by {{ l.finalizedBy.name }}
                  </div>
                  <div
                    v-if="l.currentBid && (l.finalAmount !== l.currentBid || l.currentBidder?.userId !== l.finalWinnerUser?.userId)"
                    class="mt-1 text-xs text-gray-400"
                  >
                    Online high: ${{ l.currentBid }}<span v-if="l.currentBidder"> by {{ l.currentBidder.name }}</span>
                  </div>
                </template>
                <template v-else>
                  <div v-if="data.auction.status === 'ended'" class="text-xs uppercase tracking-wide text-gray-400">
                    Not finalized yet
                  </div>
                  <div v-if="l.currentBid">
                    <span class="text-lg font-semibold">${{ l.currentBid }}</span>
                    <span v-if="l.currentBidder" class="ms-2 text-sm text-gray-700">{{ l.currentBidder.name }}</span>
                  </div>
                  <div v-else class="text-gray-400">—</div>
                </template>
              </div>
            </div>

            <!-- Edit mode: amount + winner typeahead + per-row save. -->
            <div v-if="editMode && canFinalize" class="mt-3 grid gap-2 sm:grid-cols-[120px,1fr,auto]">
              <label class="block">
                <span class="block text-xs uppercase tracking-wide text-gray-500">Amount</span>
                <input
                  v-model.number="ensureDraft(l).amount"
                  type="number"
                  min="1"
                  class="input mt-1 w-full"
                  :disabled="ensureDraft(l).saving"
                >
              </label>

              <label class="relative block">
                <span class="block text-xs uppercase tracking-wide text-gray-500">
                  Winner
                  <span
                    class="ms-1 rounded px-1.5 py-0.5 text-[10px] uppercase"
                    :class="ensureDraft(l).winnerUserId
                      ? 'bg-blue-100 text-blue-700'
                      : (ensureDraft(l).query.trim() ? 'bg-amber-100 text-amber-700' : 'bg-gray-100 text-gray-500')"
                  >
                    {{ ensureDraft(l).winnerUserId ? 'Member' : (ensureDraft(l).query.trim() ? 'Guest' : '—') }}
                  </span>
                </span>
                <div class="relative">
                  <input
                    v-model="ensureDraft(l).query"
                    type="text"
                    placeholder="Type a member name, or a guest's name"
                    class="input mt-1 w-full"
                    :disabled="ensureDraft(l).saving"
                    @input="onQueryInput(l)"
                    @focus="ensureDraft(l).showMatches = ensureDraft(l).matches.length > 0"
                    @blur="hideMatchesSoon(l)"
                  >
                  <button
                    v-if="ensureDraft(l).winnerUserId || ensureDraft(l).query"
                    type="button"
                    class="absolute end-2 top-1/2 -translate-y-1/2 text-xs text-gray-500 hover:text-gray-700"
                    @click="clearWinner(l)"
                  >
                    clear
                  </button>
                </div>
                <ul
                  v-if="ensureDraft(l).showMatches"
                  class="absolute z-10 mt-1 w-full overflow-hidden rounded border bg-white shadow"
                >
                  <li
                    v-for="m in ensureDraft(l).matches"
                    :key="m.userId"
                    class="cursor-pointer px-3 py-2 text-sm hover:bg-blue-50"
                    @mousedown.prevent="pickMember(l, m)"
                  >
                    <div class="font-medium">{{ m.userName || `${m.firstName ?? ''} ${m.lastName ?? ''}`.trim() }}</div>
                    <div class="text-xs text-gray-500">
                      {{ m.userEmail }}<span v-if="m.minyanName"> · {{ m.minyanName }}</span>
                    </div>
                  </li>
                </ul>
              </label>

              <div class="flex items-end">
                <button
                  class="btn-primary text-sm"
                  :disabled="rowSaveDisabled(l)"
                  @click="saveRow(l)"
                >
                  {{ ensureDraft(l).saving ? 'Saving…' : 'Save' }}
                </button>
              </div>
            </div>

            <p v-if="editMode && drafts[l.lotId]?.rowError" class="mt-1 text-xs text-red-600">
              {{ drafts[l.lotId].rowError }}
            </p>
            <p v-if="editMode && drafts[l.lotId]?.rowOk" class="mt-1 text-xs text-green-600">
              Saved.
            </p>
          </li>
        </ul>
      </section>

      <p class="mt-4 text-xs text-gray-500">
        Need a printable version? Use the
        <NuxtLink :to="`/admin/auctions/${auctionId}/print`" class="text-blue-600 hover:underline">
          print view
        </NuxtLink>.
      </p>
    </template>
  </div>
</template>
