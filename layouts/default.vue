<script setup lang="ts">
const session = useSessionStore()
const { currentUser } = useAuth()

if (currentUser.value && !session.me) await session.loadMe()

watch(currentUser, async (u) => {
  if (u && !session.me) await session.loadMe()
  else if (!u) session.clear()
})
</script>

<template>
  <div class="min-h-screen bg-gray-50 text-gray-900">
    <AppHeader />
    <main class="px-4 py-6 sm:px-6">
      <slot />
    </main>
  </div>
</template>
