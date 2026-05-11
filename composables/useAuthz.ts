/**
 * Permission shape mirrors the backend Permission enum. Treat as opaque
 * strings on the client — the source of truth is server-side
 * {@code com.shul.service.permission.Permission}.
 */
export type Permission =
  // Operational (per-minyan)
  | 'MANAGE_AUCTION'
  | 'MANAGE_LOTS'
  | 'MANAGE_TEMPLATES'
  | 'SEND_INVITATIONS'
  | 'BLOCK_MEMBER'
  | 'VIEW_ANALYTICS_AGGREGATE'
  | 'VIEW_ANALYTICS_PII'
  | 'VIEW_AUDIT_LOG'
  | 'PROMOTE_ADMIN'
  | 'DEMOTE_ADMIN'
  | 'EDIT_MINYAN_SETTINGS'
  | 'OVERRIDE_AUCTION_RESULT'
  // Structural (per-shul) — held by SHUL_ADMIN only
  | 'MANAGE_MINYAN_LIFECYCLE'
  | 'ASSIGN_RABBI'
  | 'EDIT_SHUL_SETTINGS'
  | 'INVITE_SHUL_ADMIN'

export type Scope =
  | { kind: 'minyan'; id?: number | null }
  | { kind: 'shul'; id?: number | null }

/**
 * Permission helper backed by {@code me.permissions} (per-minyan) and
 * {@code me.shulPermissions} (per-shul) from the /me payload. The backend
 * computes the matrix server-side; this just reads what it sent.
 *
 * Usage:
 *   const { can } = useAuthz()
 *   // Per-minyan (default scope), implicit active-admin-minyan:
 *   <button :disabled="!can('PROMOTE_ADMIN')">Promote</button>
 *   // Explicit minyan:
 *   <div v-if="can('VIEW_ANALYTICS_PII', { kind: 'minyan', id: someMinyanId })">…</div>
 *   // Shul scope:
 *   <button :disabled="!can('ASSIGN_RABBI', { kind: 'shul', id: shulId })">Assign Rabbi</button>
 *
 * When the scope id is omitted, falls back to the first reasonable id in
 * scope (active admin minyan, or first shul-admin shul).
 */
export function useAuthz() {
  const session = useSessionStore()

  function can(permission: Permission, scope?: Scope): boolean {
    const kind = scope?.kind ?? 'minyan'
    if (kind === 'shul') {
      const id = scope?.id ?? session.firstShulAdminShulId
      if (id == null) return false
      return session.permissionsForShul(id).includes(permission)
    }
    const id = scope?.id ?? session.effectiveAdminMinyanId
    if (id == null) return false
    return session.permissionsFor(id).includes(permission)
  }

  const isPlatformOwner = computed(() => session.isPlatformOwner)
  const isShulAdmin = computed(() => session.isShulAdmin)

  return { can, isPlatformOwner, isShulAdmin }
}
