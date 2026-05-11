import { defineStore } from 'pinia'
import { ApiError } from '~/composables/useApi'

export type Auction = {
  id: number
  name: string
  type: string
  status: string
  eventDate: string
  endsAt: string | null
  increment: number
  // Per-minyan presentation, copied from the auction's minyan on read.
  // Optional so older payloads (and unit tests with hand-built objects)
  // don't have to spell every field.
  auctionHeaderEn?: string | null
  auctionHeaderHe?: string | null
  auctionHeaderRu?: string | null
  auctionFooterEn?: string | null
  auctionFooterHe?: string | null
  auctionFooterRu?: string | null
}

export type Lot = {
  id: number
  aliyahName: string
  order: number
  titleEn: string | null
  titleHe: string | null
  titleRu: string | null
  currentBid: number | null
  currentBidderId: number | null
  currentBidderName: string | null
  currentBidderEmail: string | null
  currentBidderPhone: string | null
  currentBidAt: string | null
  note: string | null
}

type LotUpdate = {
  lotId: number
  currentBid: number
  currentBidderId: number | null
  currentBidderName: string | null
  currentBidAt: string | null
  retracted?: boolean
}

const TOAST_TTL_MS = 5000

let toastTimer: ReturnType<typeof setTimeout> | null = null
const inflightBidLots = new Set<number>()

export const useAuctionStore = defineStore('auction', {
  state: () => ({
    auction: null as Auction | null,
    lots: [] as Lot[],
    loading: false,
    error: null as string | null,
    toast: null as { kind: 'error' | 'info'; message: string } | null,
  }),
  actions: {
    async selectAuction(id: number) {
      const api = useApi()
      this.auction = await api.get<Auction>(`/auctions/${id}`)
      this.lots = await api.get<Lot[]>(`/auctions/${id}/lots`)
    },

    /**
     * Refetch the lot list for {@code id}. Used by the SSE handler to
     * re-hydrate after a (re)connect — any bid placed during a network blip
     * would be invisible until the next live update otherwise. Cheap; a
     * single GET. Falls back to no-op if the store is on a different auction.
     */
    async refreshLots(id: number) {
      if (this.auction?.id !== id) return
      const api = useApi()
      try {
        this.lots = await api.get<Lot[]>(`/auctions/${id}/lots`)
      } catch {
        // Don't surface — the next bid event or page action will retry.
      }
    },

    applyLotUpdate(u: LotUpdate) {
      const lot = this.lots.find((l) => l.id === u.lotId)
      if (!lot) return
      const bidderChanged = lot.currentBidderId !== u.currentBidderId
      lot.currentBid = u.currentBid
      lot.currentBidderId = u.currentBidderId
      lot.currentBidderName = u.currentBidderName ?? null
      lot.currentBidAt = u.currentBidAt
      // SSE never carries email/phone (privacy). Whenever the bidder changes,
      // any locally-cached PII for the previous bidder is stale; clear it and
      // let an admin REST refetch repopulate. For non-admin sessions these
      // fields are always null anyway.
      if (bidderChanged) {
        lot.currentBidderEmail = null
        lot.currentBidderPhone = null
      }
    },

    async placeBid(lotId: number, amount: number) {
      // Serialize per lot — a second click while the first is in-flight would
      // snapshot an optimistic value and, on rollback, restore that optimistic
      // value as if it were authoritative.
      if (inflightBidLots.has(lotId)) return
      const lot = this.lots.find((l) => l.id === lotId)
      if (!lot) return
      const session = useSessionStore()
      const prev = {
        currentBid: lot.currentBid,
        currentBidderId: lot.currentBidderId,
        currentBidderName: lot.currentBidderName,
        currentBidAt: lot.currentBidAt,
      }
      inflightBidLots.add(lotId)
      lot.currentBid = amount
      lot.currentBidderId = session.me?.id ?? null
      lot.currentBidderName = session.me?.name ?? null
      lot.currentBidAt = new Date().toISOString()
      try {
        const api = useApi()
        await api.post<{ ok: boolean }>(`/bids`, { lotId, amount })
        this.setToast({ kind: 'info', message: `Bid $${amount} placed` })
      } catch (e) {
        lot.currentBid = prev.currentBid
        lot.currentBidderId = prev.currentBidderId
        lot.currentBidderName = prev.currentBidderName
        lot.currentBidAt = prev.currentBidAt
        const msg = e instanceof ApiError ? e.message : e instanceof Error ? e.message : 'Bid rejected'
        this.setToast({ kind: 'error', message: msg })
      } finally {
        inflightBidLots.delete(lotId)
      }
    },

    setToast(t: { kind: 'error' | 'info'; message: string }) {
      this.toast = t
      if (!import.meta.client) return
      if (toastTimer) clearTimeout(toastTimer)
      toastTimer = setTimeout(() => {
        this.toast = null
        toastTimer = null
      }, TOAST_TTL_MS)
    },

    clearToast() {
      this.toast = null
      if (toastTimer) {
        clearTimeout(toastTimer)
        toastTimer = null
      }
    },
  },
})
