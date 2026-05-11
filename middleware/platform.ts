/**
 * Gates /admin/platform/** to platform owners. Redirects:
 *   - unauthenticated → /login
 *   - authenticated but not platform owner → /admin if they're a regular admin,
 *     otherwise / (member-facing landing).
 *
 * The authoritative check is server-side (PlatformController.requirePlatformOwner);
 * this middleware just hides the UI so non-owners don't hit a 403 dead end.
 * Bundle exposure trade-off mirrors middleware/admin.ts — see SECURITY_PLAN.md M9.
 */
export default defineNuxtRouteMiddleware(async (to) => {
  if (!to.path.startsWith('/admin/platform')) return
  const session = useSessionStore()
  if (!session.me) await session.loadMe()
  if (!session.me) return navigateTo('/login?redirect=' + encodeURIComponent(to.fullPath))
  if (!session.isPlatformOwner) return navigateTo(session.isAdmin ? '/admin' : '/')
})
