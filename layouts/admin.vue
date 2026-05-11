<script setup lang="ts">
const session = useSessionStore()
const route = useRoute()

if (!session.me) await session.loadMe()

const navItems = computed(() => {
  // Shul-admin-only (no minyan-admin role): show only the shul-admin surface,
  // optionally with the platform link for platform owners.
  if (session.isShulAdmin && !session.isAdmin) {
    const items = [{ to: '/admin/shul', label: 'Shul' }]
    if (session.isPlatformOwner) items.push({ to: '/admin/platform/shuls', label: 'Platform' })
    return items
  }
  // Platform-owner-only (no minyan-admin and no shul-admin role): just the platform link.
  if (session.isPlatformOwner && !session.isAdmin && !session.isShulAdmin) {
    return [
      { to: '/admin/platform/shuls', label: 'Platform' },
    ]
  }
  const items = [
    { to: '/admin', label: 'Dashboard' },
    { to: '/admin/auctions', label: 'Auctions' },
    { to: '/admin/templates', label: 'Templates' },
    { to: '/admin/members', label: 'Members' },
    { to: '/admin/settings', label: 'Settings' },
    { to: '/admin/analytics', label: 'Analytics' },
    { to: '/admin/audit', label: 'Audit log' },
  ]
  if (session.isShulAdmin) items.push({ to: '/admin/shul', label: 'Shul' })
  if (session.isPlatformOwner) items.push({ to: '/admin/platform/shuls', label: 'Platform' })
  return items
})

function isActive(item: { to: string }) {
  if (item.to === '/admin') return route.path === '/admin'
  if (item.to === '/admin/platform/shuls') return route.path.startsWith('/admin/platform')
  if (item.to === '/admin/shul') return route.path.startsWith('/admin/shul') && !route.path.startsWith('/admin/shul/platform')
  return route.path.startsWith(item.to)
}

const activeLabel = computed(() => navItems.value.find(isActive)?.label ?? 'Admin')

const mobileNavOpen = ref(false)
// Auto-close after navigation: tapping a link dismisses the drawer.
watch(() => route.fullPath, () => { mobileNavOpen.value = false })
</script>

<template>
  <div class="min-h-screen bg-gray-50 text-gray-900">
    <AppHeader />

    <!-- Desktop sub-nav: visible at sm+, full horizontal strip -->
    <div class="hidden border-b bg-white sm:block">
      <nav class="mx-auto flex max-w-5xl items-center gap-1 px-4 sm:px-6">
        <NuxtLink
          v-for="item in navItems"
          :key="item.to"
          :to="item.to"
          class="shrink-0 border-b-2 px-3 py-2.5 text-sm whitespace-nowrap transition-colors"
          :class="isActive(item)
            ? 'border-blue-600 font-medium text-blue-700'
            : 'border-transparent text-gray-600 hover:text-gray-900'"
        >
          {{ item.label }}
        </NuxtLink>
      </nav>
    </div>

    <!-- Mobile sub-nav: collapsible, shows the active page label as the closed state -->
    <div class="border-b bg-white sm:hidden">
      <button
        type="button"
        class="flex w-full items-center justify-between px-4 py-3 text-sm"
        :aria-expanded="mobileNavOpen"
        aria-controls="admin-mobile-nav"
        @click="mobileNavOpen = !mobileNavOpen"
      >
        <span class="flex items-center gap-2">
          <span class="text-xs uppercase tracking-wide text-gray-500">Admin</span>
          <span class="font-medium text-gray-900">{{ activeLabel }}</span>
        </span>
        <svg
          class="h-5 w-5 text-gray-500 transition-transform"
          :class="{ 'rotate-180': mobileNavOpen }"
          fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"
        >
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      <nav v-if="mobileNavOpen" id="admin-mobile-nav" class="border-t bg-white">
        <NuxtLink
          v-for="item in navItems"
          :key="item.to"
          :to="item.to"
          class="block border-b border-gray-100 px-4 py-3 text-sm last:border-b-0"
          :class="isActive(item)
            ? 'bg-blue-50 font-medium text-blue-700'
            : 'text-gray-700 hover:bg-gray-50'"
        >
          {{ item.label }}
        </NuxtLink>
      </nav>
    </div>

    <MinyanSwitcher
      v-if="session.me && session.me.adminMinyanIds.length > 1"
      :minyan-ids="session.me.adminMinyanIds"
      :active-id="session.effectiveAdminMinyanId"
      class="mx-auto max-w-5xl px-4 pt-4 sm:px-6"
      @select="session.setActiveAdminMinyan"
    />
    <main class="px-4 py-6 sm:px-6">
      <slot />
    </main>
  </div>
</template>
