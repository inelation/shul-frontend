/**
 * Live countdown / status label for auctions.
 *
 * For active auctions the label always shows the full breakdown down to
 * seconds: "Closes in 1d 22h 34min 56sec". Leading-zero units are dropped
 * so the label tightens as the deadline approaches:
 *
 *   1d 22h 34min 56sec   →   22h 34min 56sec
 *                        →   34min 56sec
 *                        →   56sec
 *
 * Refresh cadence is 1s while bidding is open so the seconds tick visibly.
 * Non-active states get a static label and refreshMs=0.
 */

export type AuctionStatus = 'draft' | 'scheduled' | 'active' | 'ended' | 'cancelled'

export type AuctionLabelInput = {
  status: AuctionStatus | string
  endsAt?: string | Date | null
  eventDate?: string | Date | null
  now?: Date
}

export type AuctionLabel = {
  text: string
  kind: 'urgent' | 'active' | 'scheduled' | 'ended' | 'cancelled' | 'draft' | 'unknown'
  refreshMs: number
}

const MIN = 60_000
const HOUR = 60 * MIN
const DAY = 24 * HOUR

function asDate(v: string | Date | null | undefined): Date | null {
  if (v == null) return null
  if (v instanceof Date) return v
  const d = new Date(v)
  return Number.isFinite(d.getTime()) ? d : null
}

/**
 * Format an ISO event_date / Date as a short locale-agnostic label like
 * "8 Iyar 2026" — but we don't have a Hebrew-calendar formatter wired in yet,
 * so for now return the ISO date. UI can override formatting later by passing
 * its own preformatted eventDate label.
 */
function formatEventDate(v: string | Date | null | undefined): string {
  const d = asDate(v)
  if (!d) return ''
  return d.toISOString().slice(0, 10)
}

export function auctionLabel(input: AuctionLabelInput): AuctionLabel {
  const now = input.now ?? new Date()
  const status = (input.status ?? '').toLowerCase()
  const endsAt = asDate(input.endsAt)
  const eventDateText = formatEventDate(input.eventDate)

  if (status === 'cancelled') {
    return { text: 'Cancelled', kind: 'cancelled', refreshMs: 0 }
  }
  if (status === 'draft') {
    return { text: 'Draft', kind: 'draft', refreshMs: 0 }
  }
  if (status === 'ended') {
    return {
      text: eventDateText ? `Ended ${eventDateText}` : 'Ended',
      kind: 'ended',
      refreshMs: 0,
    }
  }
  if (status === 'scheduled') {
    return {
      text: eventDateText ? `Scheduled for ${eventDateText}` : 'Scheduled',
      kind: 'scheduled',
      refreshMs: 0,
    }
  }
  if (status !== 'active') {
    return { text: status || 'Unknown', kind: 'unknown', refreshMs: 0 }
  }

  // status === 'active'
  if (!endsAt) {
    return { text: 'Bidding open', kind: 'active', refreshMs: 0 }
  }
  const remainingMs = endsAt.getTime() - now.getTime()
  if (remainingMs <= 0) {
    return {
      text: eventDateText ? `Ended ${eventDateText}` : 'Ended',
      kind: 'ended',
      refreshMs: 0,
    }
  }

  const days = Math.floor(remainingMs / DAY)
  const hours = Math.floor((remainingMs % DAY) / HOUR)
  const mins = Math.floor((remainingMs % HOUR) / MIN)
  const secs = Math.max(0, Math.floor((remainingMs % MIN) / 1000))

  // Drop leading-zero units so the label tightens naturally:
  //   1d 22h 34min 56sec  →  22h 34min 56sec  →  34min 56sec  →  56sec
  // Seconds always show — this is the live tick.
  const parts: string[] = []
  if (days > 0) parts.push(`${days}d`)
  if (days > 0 || hours > 0) parts.push(`${hours}h`)
  if (days > 0 || hours > 0 || mins > 0) parts.push(`${mins}min`)
  parts.push(`${secs}sec`)

  // Highlight the final five minutes as urgent for callers that style on kind.
  const kind: AuctionLabel['kind'] = remainingMs < 5 * MIN ? 'urgent' : 'active'
  return {
    text: `Closes in ${parts.join(' ')}`,
    kind,
    refreshMs: 1000,
  }
}

/**
 * Vue composable: returns a reactive {@code label} ref that re-computes on
 * an adaptive interval driven by the label's own refreshMs. Stops ticking
 * automatically when the component unmounts.
 */
export function useAuctionLabel(input: () => AuctionLabelInput) {
  const label = ref<AuctionLabel>(auctionLabel(input()))
  let timer: ReturnType<typeof setTimeout> | null = null

  function recompute() {
    label.value = auctionLabel({ ...input(), now: new Date() })
    schedule()
  }

  function schedule() {
    if (timer) {
      clearTimeout(timer)
      timer = null
    }
    if (label.value.refreshMs > 0) {
      timer = setTimeout(recompute, label.value.refreshMs)
    }
  }

  onMounted(() => {
    label.value = auctionLabel(input())
    schedule()
  })

  // Observe input changes (e.g., auction status flips from null/draft to
  // active when the Pinia store finishes loading post-mount). Without this
  // watcher the label sticks at whatever was visible at setup time — on a
  // home-page refresh that's the `?? 'draft'` fallback, which manifests as
  // "Draft" until the user navigates away and back.
  watch(input, () => recompute(), { deep: true })

  onBeforeUnmount(() => {
    if (timer) {
      clearTimeout(timer)
      timer = null
    }
  })

  return label
}
