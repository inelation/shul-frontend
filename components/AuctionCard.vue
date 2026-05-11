<script setup lang="ts">
import { auctionLabel, type AuctionStatus } from '~/composables/useAuctionLabel'

type Props = {
  id: number
  name?: string | null
  type?: string | null
  status: AuctionStatus | string
  eventDate?: string | null
  endsAt?: string | null
  lotCount?: number | null
  totalCurrentBids?: number | null
  totalRaised?: number | null
}

const props = defineProps<Props>()

// Reactive label, ticking adaptively. Each card runs its own adaptive timer
// via useAuctionLabel; the helper auto-clears on unmount.
const label = useAuctionLabel(() => ({
  status: props.status,
  endsAt: props.endsAt,
  eventDate: props.eventDate,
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

const showTotal = computed(() => {
  if (props.status === 'active' && props.totalCurrentBids != null) {
    return { label: 'Bids on the table', value: props.totalCurrentBids }
  }
  if (props.status === 'ended' && props.totalRaised != null) {
    return { label: 'Total raised', value: props.totalRaised }
  }
  return null
})

// Quick status-fallback label since auctionLabel is only computed-time.
// Kept for non-Vue-reactive contexts where the composable isn't desired.
function fallbackLabel(): string {
  return auctionLabel({ status: props.status, endsAt: props.endsAt, eventDate: props.eventDate }).text
}
</script>

<template>
  <NuxtLink
    :to="`/auctions/${id}`"
    class="block rounded-lg border bg-white p-4 shadow-sm transition hover:border-blue-400 hover:shadow"
  >
    <div class="flex items-start justify-between gap-3">
      <div class="min-w-0">
        <div class="truncate font-medium text-gray-900">{{ name || `Auction #${id}` }}</div>
        <div class="mt-1 flex flex-wrap items-center gap-2 text-xs text-gray-500">
          <span v-if="type" class="rounded bg-gray-100 px-1.5 py-0.5 text-gray-700">{{ type }}</span>
          <span v-if="eventDate">{{ eventDate }}</span>
          <span v-if="lotCount != null">· {{ lotCount }} lots</span>
        </div>
      </div>
      <span class="shrink-0 text-sm" :class="labelClass">{{ label.text || fallbackLabel() }}</span>
    </div>
    <div v-if="showTotal" class="mt-2 text-sm text-gray-700">
      {{ showTotal.label }}: <span class="font-semibold">${{ showTotal.value }}</span>
    </div>
  </NuxtLink>
</template>
