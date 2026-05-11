// Production HTTP security headers (CSP, HSTS, X-Frame-Options, etc.) live in
// firebase.json — the static SPA is served by Firebase Hosting, which is the
// layer that sets headers in production. Defining them here via routeRules
// only affects the dev server, where a strict CSP blocks Vite HMR and the
// cross-origin call to the local backend (port 9090). See SECURITY_PLAN.md M8.

export default defineNuxtConfig({
  devServer: {
    host: '0.0.0.0',
  },
  compatibilityDate: '2025-01-01',
  // Auth-gated app, no public SEO surface — ship as a static SPA so it
  // can run on Firebase Hosting / any CDN without a Node runtime.
  // `nuxt generate` then produces .output/public/ with hashed assets +
  // a single index.html that the host rewrites all unknown paths to.
  ssr: false,
  // Devtools are a development-only inspection surface; never ship to prod.
  devtools: { enabled: process.env.NODE_ENV !== 'production' },
  typescript: { strict: true },
  modules: [
    '@nuxtjs/tailwindcss',
    '@pinia/nuxt',
    '@nuxtjs/i18n',
    '@nuxt/eslint',
  ],
  css: [
    '~/assets/css/main.css',
    'primeicons/primeicons.css',
  ],
  runtimeConfig: {
    public: {
      apiBase: process.env.NUXT_PUBLIC_API_BASE || 'http://localhost:9090/api',
      firebaseApiKey: process.env.NUXT_PUBLIC_FIREBASE_API_KEY || '',
      firebaseAuthDomain: process.env.NUXT_PUBLIC_FIREBASE_AUTH_DOMAIN || '',
      firebaseProjectId: process.env.NUXT_PUBLIC_FIREBASE_PROJECT_ID || '',
      firebaseAppId: process.env.NUXT_PUBLIC_FIREBASE_APP_ID || '',
    },
  },
  i18n: {
    defaultLocale: 'en',
    strategy: 'no_prefix',
    locales: [
      { code: 'en', name: 'English', dir: 'ltr', file: 'en.json' },
      { code: 'he', name: 'עברית', dir: 'rtl', file: 'he.json' },
      { code: 'ru', name: 'Русский', dir: 'ltr', file: 'ru.json' },
    ],
    langDir: 'locales',
  },
  routeRules: {
    // Invite landing is a client-side action (token validation runs in onMounted).
    // SSR-rendering it triggers a Pinia/devalue payload bug
    // ("obj.hasOwnProperty is not a function") so we render it client-only.
    '/invite': { ssr: false },
    '/invite/**': { ssr: false },
  },
  app: {
    pageTransition: { name: 'page', mode: 'out-in' },
    head: {
      title: 'Shul Platform',
      htmlAttrs: { lang: 'en', dir: 'ltr' },
    },
  },
})
