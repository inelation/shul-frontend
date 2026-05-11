<script setup lang="ts">
import type { Lot } from '~/stores/auction'

const props = defineProps<{
  lot: Lot
  increment: number
  canBid: boolean
}>()

const emit = defineEmits<{ (e: 'bid', amount: number): void }>()

const { locale } = useI18n()
const title = computed(() => {
  if (locale.value === 'he') return props.lot.titleHe ?? props.lot.titleEn ?? props.lot.aliyahName
  if (locale.value === 'ru') return props.lot.titleRu ?? props.lot.titleEn ?? props.lot.aliyahName
  return props.lot.titleEn ?? props.lot.aliyahName
})

const minNext = computed(() => (props.lot.currentBid ?? 0) + props.increment)
const bidAmount = ref(minNext.value)
// Keep the suggested input value pegged to minNext when the user hasn't
// explicitly typed something. Without this, a retract (currentBid drops →
// minNext drops) would leave the box at the previous, now-too-high amount
// because the original watcher only raised the value, never lowered it.
let userOverrode = false
watch(minNext, (v) => {
  if (!userOverrode || bidAmount.value < v) bidAmount.value = v
})
function onBidInput() { userOverrode = true }

function submit() {
  emit('bid', bidAmount.value)
  // Reset the override flag so the next round (after the server-side bid
  // lands and minNext rises) starts pegged to the new minimum again.
  userOverrode = false
}
</script>

<template>
  <li class="rounded-lg border bg-white p-4">
    <div class="flex items-start justify-between gap-3">
      <div class="min-w-0 flex-1">
        <div class="font-medium">{{ title }}</div>
        <!-- Admin's note for this aliyah (e.g. "segulah for parnassa"). -->
        <div v-if="lot.note" class="mt-0.5 text-sm italic text-gray-600">{{ lot.note }}</div>
        <div class="mt-0.5 text-sm text-gray-600">
          <span v-if="lot.currentBid">
            ${{ lot.currentBid }}
            <span v-if="lot.currentBidderName" class="text-gray-400"> — {{ lot.currentBidderName }}</span>
          </span>
          <span v-else class="text-gray-400">No bids yet</span>
        </div>
      </div>
      <!-- Desktop bid controls -->
      <div class="hidden items-center gap-2 sm:flex">
        <input
          v-model.number="bidAmount"
          type="number"
          :min="minNext"
          :step="increment"
          :disabled="!canBid"
          class="w-28 rounded-lg border border-gray-300 px-3 py-2 text-end text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          @input="onBidInput"
        >
        <button
          type="button"
          :disabled="!canBid || bidAmount < minNext"
          class="btn-primary whitespace-nowrap"
          @click="submit"
        >
          {{ $t('lot.bid') }}
        </button>
      </div>
    </div>
    <!-- Mobile bid controls -->
    <div class="mt-3 flex items-center gap-2 sm:hidden">
      <input
        v-model.number="bidAmount"
        type="number"
        :min="minNext"
        :step="increment"
        :disabled="!canBid"
        class="min-w-0 flex-1 rounded-lg border border-gray-300 px-3 py-2.5 text-end text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        @input="onBidInput"
      >
      <button
        type="button"
        :disabled="!canBid || bidAmount < minNext"
        class="btn-primary shrink-0 px-6 py-2.5"
        @click="submit"
      >
        {{ $t('lot.bid') }}
      </button>
    </div>
  </li>
</template>
