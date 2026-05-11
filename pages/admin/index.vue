<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: ['admin'] })

const session = useSessionStore()
if (!session.me) await session.loadMe()

const baseTiles = [
  { to: '/admin/auctions', label: 'Auctions', desc: 'Create, edit, activate or cancel auctions.' },
  { to: '/admin/templates', label: 'Templates', desc: 'Reusable lot templates for generating auctions.' },
  { to: '/admin/members', label: 'Members', desc: 'Invite, view, and manage members. Promote admins, view admin cap.' },
  { to: '/admin/settings', label: 'Settings', desc: 'Minyan name, home page, and auction-page presentation.' },
  { to: '/admin/analytics', label: 'Analytics', desc: 'Per-minyan totals and aliyah popularity.' },
  { to: '/admin/audit', label: 'Audit log', desc: 'Recent admin actions for accountability.' },
]
const platformTile = {
  to: '/admin/platform/shuls',
  label: 'Platform',
  desc: 'Create shuls, manage minyanim, assign Rabbis (platform owner only).',
}
const tiles = computed(() => session.isPlatformOwner ? [...baseTiles, platformTile] : baseTiles)
</script>

<template>
  <div class="mx-auto max-w-4xl">
    <div class="mb-6">
      <h1 class="text-2xl font-semibold">Dashboard</h1>
      <p class="mt-1 text-sm text-gray-600">Signed in as {{ session.me?.name }}</p>
    </div>

    <div class="grid gap-3 sm:grid-cols-2">
      <NuxtLink
        v-for="tile in tiles"
        :key="tile.to"
        :to="tile.to"
        class="rounded-lg border bg-white p-4 shadow-sm transition hover:border-blue-400 hover:shadow"
      >
        <div class="font-medium text-gray-900">{{ tile.label }}</div>
        <div class="mt-1 text-sm text-gray-500">{{ tile.desc }}</div>
      </NuxtLink>
    </div>
  </div>
</template>
