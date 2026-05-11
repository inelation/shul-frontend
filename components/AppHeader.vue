<script setup lang="ts">
const { t } = useI18n()
const { currentUser, signOut } = useAuth()
const session = useSessionStore()
const route = useRoute()

const mobileOpen = ref(false)
// Auto-close after navigation so tapping a link dismisses the drawer.
watch(() => route.fullPath, () => { mobileOpen.value = false })

async function doSignOut() {
  mobileOpen.value = false
  await signOut()
}
</script>

<template>
  <header class="border-b bg-white">
    <div class="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3 sm:px-6">
      <NuxtLink to="/" class="text-lg font-semibold text-gray-900">{{ t('app.title') }}</NuxtLink>
      <div class="flex-1" />

      <!-- Desktop nav: ≥ sm -->
      <nav class="hidden items-center gap-2 text-sm sm:flex sm:gap-3">
        <template v-if="currentUser">
          <NuxtLink
            to="/"
            class="text-gray-600 hover:text-gray-900"
            exact-active-class="text-gray-900 font-medium"
          >
            Auctions
          </NuxtLink>
          <NuxtLink to="/m" class="text-gray-600 hover:text-gray-900">Minyanim</NuxtLink>
          <NuxtLink to="/my-bids" class="text-gray-600 hover:text-gray-900">{{ t('nav.myBids') }}</NuxtLink>
          <NuxtLink to="/profile" class="text-gray-600 hover:text-gray-900">{{ t('nav.profile') }}</NuxtLink>
          <NuxtLink
            v-if="session.isPlatformOwner"
            to="/admin/platform/shuls"
            class="rounded-lg bg-purple-700 px-2.5 py-1.5 text-white hover:bg-purple-800"
          >
            Platform
          </NuxtLink>
          <NuxtLink
            v-if="session.isShulAdmin"
            to="/admin/shul"
            class="rounded-lg bg-indigo-700 px-2.5 py-1.5 text-white hover:bg-indigo-800"
          >
            Shul
          </NuxtLink>
          <NuxtLink
            v-if="session.isAdmin"
            to="/admin"
            class="rounded-lg bg-gray-800 px-2.5 py-1.5 text-white hover:bg-gray-700"
          >
            Admin
          </NuxtLink>
          <span class="hidden text-gray-500 sm:inline">{{ session.me?.name || currentUser.email }}</span>
          <button class="btn-secondary py-1.5 text-xs" @click="doSignOut">{{ t('nav.signOut') }}</button>
        </template>
        <NuxtLink v-else to="/login" class="btn-primary">{{ t('nav.signIn') }}</NuxtLink>
      </nav>

      <!-- Mobile: hamburger toggle -->
      <button
        v-if="currentUser"
        type="button"
        class="inline-flex h-10 w-10 items-center justify-center rounded-md text-gray-700 hover:bg-gray-100 sm:hidden"
        :aria-expanded="mobileOpen"
        aria-controls="app-mobile-nav"
        aria-label="Toggle navigation menu"
        @click="mobileOpen = !mobileOpen"
      >
        <svg v-if="!mobileOpen" class="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h16" />
        </svg>
        <svg v-else class="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
      <NuxtLink v-else to="/login" class="btn-primary sm:hidden">{{ t('nav.signIn') }}</NuxtLink>
    </div>

    <!-- Mobile drawer -->
    <nav
      v-if="currentUser && mobileOpen"
      id="app-mobile-nav"
      class="border-t bg-white sm:hidden"
    >
      <div class="space-y-1 px-3 py-3">
        <NuxtLink
          to="/"
          class="block rounded-md px-3 py-3 text-base text-gray-700 hover:bg-gray-100"
          exact-active-class="bg-blue-50 font-medium text-blue-700"
        >
          Auctions
        </NuxtLink>
        <NuxtLink to="/m" class="block rounded-md px-3 py-3 text-base text-gray-700 hover:bg-gray-100">
          Minyanim
        </NuxtLink>
        <NuxtLink to="/my-bids" class="block rounded-md px-3 py-3 text-base text-gray-700 hover:bg-gray-100">
          {{ t('nav.myBids') }}
        </NuxtLink>
        <NuxtLink to="/profile" class="block rounded-md px-3 py-3 text-base text-gray-700 hover:bg-gray-100">
          {{ t('nav.profile') }}
        </NuxtLink>
        <NuxtLink
          v-if="session.isPlatformOwner"
          to="/admin/platform/shuls"
          class="block rounded-md bg-purple-700 px-3 py-3 text-base text-white hover:bg-purple-800"
        >
          Platform
        </NuxtLink>
        <NuxtLink
          v-if="session.isShulAdmin"
          to="/admin/shul"
          class="block rounded-md bg-indigo-700 px-3 py-3 text-base text-white hover:bg-indigo-800"
        >
          Shul
        </NuxtLink>
        <NuxtLink
          v-if="session.isAdmin"
          to="/admin"
          class="block rounded-md bg-gray-800 px-3 py-3 text-base text-white hover:bg-gray-700"
        >
          Admin
        </NuxtLink>

        <div class="mt-2 border-t pt-2">
          <p class="truncate px-3 py-1 text-xs text-gray-500">
            {{ session.me?.name || currentUser.email }}
          </p>
          <button
            class="block w-full rounded-md px-3 py-3 text-start text-base text-gray-700 hover:bg-gray-100"
            @click="doSignOut"
          >
            {{ t('nav.signOut') }}
          </button>
        </div>
      </div>
    </nav>
  </header>
</template>
