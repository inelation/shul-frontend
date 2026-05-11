/**
 * API client bound to the admin-scope active minyan. The minyan id is read
 * via a getter on every request, so switching tabs in MinyanSwitcher takes
 * effect on the next fetch without recreating the api instance — pages
 * keep one stable api ref but always send the right X-Minyan-Id.
 *
 * Use this for every page under /admin/** that targets a single minyan
 * (auctions, analytics, templates, minyan settings, audit log, etc.).
 *
 * Member-facing pages stay on useApi() with no args (which falls back to
 * session.effectiveMinyanId — the member-scope active minyan). Shul-admin
 * pages stay on useApi() with explicit shulId in the URL. Platform pages
 * stay on useApi() with no minyan binding.
 */
export function useAdminApi() {
  const session = useSessionStore()
  return useApi({ minyanId: () => session.effectiveAdminMinyanId })
}
