/**
 * Gates /admin/shul/** to users with an active shul-admin role. Redirects:
 *   - unauthenticated → /login
 *   - authenticated, regular admin (no shul-admin role) → /admin
 *   - authenticated, plain member → /
 *
 * The authoritative check is server-side in
 * {@code ShulAdminController.requireShulPermission}; this middleware just
 * hides the UI so non-shul-admins don't hit a 403 dead-end.
 */
export default defineNuxtRouteMiddleware(async (to) => {
  if (!to.path.startsWith('/admin/shul')) return
  const session = useSessionStore()
  if (!session.me) await session.loadMe()
  if (!session.me) return navigateTo('/login?redirect=' + encodeURIComponent(to.fullPath))
  if (session.isPlatformOwner) {
    // Platform owners legitimately need to view shul-admin pages for
    // operational support; let them through. Server-side gates still apply
    // (most /api/shul/{id}/... endpoints require the shul_memberships row).
    return
  }
  if (!session.isShulAdmin) return navigateTo(session.isAdmin ? '/admin' : '/')
})
