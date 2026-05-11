<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: ['admin'] })

type AliyahStat = {
  aliyahId: number
  aliyahName: string
  aliyahTitleEn: string
  totalLots: number
  lotsWithBids: number
  biddingRate: number
  totalBids: number
  avgBidsPerLot: number
  avgFinalBid: number
  maxFinalBid: number
  minFinalBid: number
}

const session = useSessionStore()
const api = useAdminApi()
const shulId = session.shulId

const stats = ref<AliyahStat[]>([])
const totalLots = ref(0)
const totalBids = ref(0)
const startDate = ref('')
const endDate = ref('')
const error = ref<string | null>(null)

async function load() {
  error.value = null
  try {
    const params = new URLSearchParams()
    if (startDate.value) params.set('startDate', startDate.value)
    if (endDate.value) params.set('endDate', endDate.value)
    const qs = params.toString() ? `?${params}` : ''
    const res = await api.get<{ aliyahTypes: AliyahStat[]; totalLots: number; totalBids: number }>(
      `/admin/shuls/${shulId}/analytics/aliyah${qs}`,
    )
    stats.value = res.aliyahTypes
    totalLots.value = res.totalLots
    totalBids.value = res.totalBids
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'load failed'
  }
}

// Refetch on admin tab change so the analytics page tracks the active minyan.
watch(() => session.effectiveAdminMinyanId, () => { void load() }, { immediate: true })
</script>

<template>
  <div class="mx-auto max-w-5xl">
    <h1 class="mb-4 text-2xl font-semibold">Analytics</h1>

    <div v-if="error" class="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{{ error }}</div>

    <div class="mb-4 flex flex-wrap items-end gap-3">
      <label class="text-sm font-medium text-gray-700">
        Start
        <input v-model="startDate" type="date" class="input mt-1">
      </label>
      <label class="text-sm font-medium text-gray-700">
        End
        <input v-model="endDate" type="date" class="input mt-1">
      </label>
      <button class="btn-primary" @click="load">Apply</button>
    </div>

    <div class="mb-4 flex gap-6 text-sm">
      <div class="rounded-lg border bg-white px-4 py-3">
        <div class="text-xs text-gray-500">Total lots</div>
        <div class="text-lg font-semibold">{{ totalLots }}</div>
      </div>
      <div class="rounded-lg border bg-white px-4 py-3">
        <div class="text-xs text-gray-500">Total bids</div>
        <div class="text-lg font-semibold">{{ totalBids }}</div>
      </div>
    </div>

    <div v-if="stats.length" class="overflow-x-auto -mx-4 sm:mx-0">
      <table class="w-full text-sm">
        <thead>
          <tr class="border-b text-gray-500">
            <th class="py-2.5 text-start">Aliyah</th>
            <th class="py-2.5 text-end">Lots</th>
            <th class="py-2.5 text-end">With bids</th>
            <th class="py-2.5 text-end">Bids</th>
            <th class="py-2.5 text-end">Avg final</th>
            <th class="py-2.5 text-end">Max final</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="s in stats" :key="s.aliyahId" class="border-b hover:bg-gray-50">
            <td class="py-2.5">{{ s.aliyahTitleEn || s.aliyahName }}</td>
            <td class="py-2.5 text-end">{{ s.totalLots }}</td>
            <td class="py-2.5 text-end">{{ s.lotsWithBids }} ({{ s.biddingRate.toFixed(0) }}%)</td>
            <td class="py-2.5 text-end">{{ s.totalBids }}</td>
            <td class="py-2.5 text-end">${{ s.avgFinalBid }}</td>
            <td class="py-2.5 text-end">${{ s.maxFinalBid }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <EmptyState v-else message="No analytics data yet." />
  </div>
</template>
