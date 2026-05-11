<script setup lang="ts">
// Renders the per-minyan auction-page header or footer above/below the
// auction content. Empty/null fields render nothing (no border, no
// whitespace). Markdown source for now is rendered as whitespace-pre-wrap
// (same as the minyan home body) — swap in a markdown renderer later if
// the editor demands richer formatting.

type Props = {
  en?: string | null
  he?: string | null
  ru?: string | null
}
const props = defineProps<Props>()

const { locale } = useI18n()

const text = computed(() => {
  const code = (locale.value || 'en').toLowerCase()
  // Locale fallback chain: prefer the active locale, then fall through the
  // others. Mirrors pages/m/[minyanId]/index.vue.
  const pick = code.startsWith('he')
    ? props.he
    : code.startsWith('ru')
      ? props.ru
      : props.en
  return (pick || props.en || props.he || props.ru || '').trim() || null
})

const isHebrew = computed(() => {
  if (!text.value) return false
  const code = (locale.value || 'en').toLowerCase()
  // RTL only when we're actually rendering the Hebrew variant.
  return code.startsWith('he') && !!props.he
})
</script>

<template>
  <section
    v-if="text"
    class="rounded-md border bg-amber-50/40 px-3 py-2 text-sm text-gray-800 whitespace-pre-wrap"
    :dir="isHebrew ? 'rtl' : 'ltr'"
  >
    {{ text }}
  </section>
</template>
