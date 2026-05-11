/**
 * Gates /admin/** routes to users who have a rabbi/admin membership in any
 * minyan. The authoritative check is on the backend (AdminController calls
 * requireAdmin on every mutating endpoint); this middleware only hides the
 * UI from non-admins so they don't hit a 403 dead end.
 *
 * Bundle exposure is accepted by design (SECURITY_PLAN.md M9): the admin
 * page chunks ship to any authenticated user who knows where to look, since
 * Nuxt's default code-splitting does not gate by role. A determined client
 * can read the bundle and learn endpoint paths and feature names — recon,
 * not a data breach. All actual data and mutations are gated server-side by
 * RBAC + RLS. Promote to a separate, load-balancer-gated admin SPA only if
 * threat modelling determines that the recon surface is unacceptable.
 */
export default defineNuxtRouteMiddleware(async (to) => {
  if (!to.path.startsWith('/admin')) return
  // Platform-owner routes have their own dedicated gate in middleware/platform.ts.
  if (to.path.startsWith('/admin/platform')) return
  // Shul-admin routes have their own gate in middleware/shul.ts; a shul admin
  // who is not also a Rabbi/admin of a minyan has isAdmin=false but still
  // legitimately accesses /admin/shul/**.
  if (to.path.startsWith('/admin/shul')) return
  const session = useSessionStore()
  if (!session.me) await session.loadMe()
  if (!session.me) return navigateTo('/login?redirect=' + encodeURIComponent(to.fullPath))
  if (!session.isAdmin) return navigateTo('/')
})
