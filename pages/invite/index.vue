<script setup lang="ts">
// Backwards-compat redirect for older invitation emails that used
// /invite?token=xxx instead of /invite/xxx.
const route = useRoute()
const token = String(route.query.token ?? '')
if (token) {
  await navigateTo(`/invite/${token}`, { replace: true })
}
</script>

<template>
  <div class="mx-auto max-w-md">
    <p v-if="!route.query.token" class="rounded-lg bg-red-50 p-3 text-sm text-red-700">
      Missing invitation token.
    </p>
  </div>
</template>
