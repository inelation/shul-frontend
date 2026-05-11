import { defineStore } from 'pinia'

export type MinyanInfo = {
  id: number
  name: string
}

export type Me = {
  id: number
  firstName: string
  lastName: string
  name: string
  email: string
  phone: string
  shulId: number
  shulIds: number[]
  minyanIds: number[]
  adminMinyanIds: number[]
  minyanim: MinyanInfo[]
  isAdmin: boolean
  // PLATFORM_OWNER_EMAIL self-promoted users carry 'owner'; everyone else is null.
  platformRole: 'owner' | null
  // Per-minyan permission set (map keyed by stringified minyanId — JSON map keys
  // are always strings on the wire). Use sessionStore.permissionsFor(id) to read.
  permissions: Record<string, string[]>
  // Per-shul role (today only 'shul_admin') — keyed by stringified shulId.
  shulRoles: Record<string, 'shul_admin'>
  // Per-shul permission set — same shape as `permissions` but at the shul scope.
  // Returned by /me from RoleService.permissionsForShul. Use permissionsForShul(id).
  shulPermissions: Record<string, string[]>
}

const ACTIVE_MINYAN_KEY = 'shul:activeMinyanId'
const ACTIVE_ADMIN_MINYAN_KEY = 'shul:activeAdminMinyanId'

export const useSessionStore = defineStore('session', {
  state: () => ({
    me: null as Me | null,
    loading: false,
    error: null as string | null,
    activeMinyanId: null as number | null,
    activeAdminMinyanId: null as number | null,
  }),
  getters: {
    isAdmin: (state) => !!state.me?.isAdmin,
    isPlatformOwner: (state) => state.me?.platformRole === 'owner',
    /**
     * Shul ids the caller holds an active shul-admin role for.
     * Empty array if they hold no shul-admin row.
     */
    shulAdminShulIds: (state) => Object.keys(state.me?.shulRoles ?? {}).map(Number),
    /** Whether the caller is a shul admin of any shul. */
    isShulAdmin: (state) => Object.keys(state.me?.shulRoles ?? {}).length > 0,
    /** First shul the caller administers, or null. Used to redirect /admin/shul → /admin/shul/{id}. */
    firstShulAdminShulId: (state) => {
      const ids = Object.keys(state.me?.shulRoles ?? {});
      return ids.length ? Number(ids[0]) : null;
    },
    firstAdminMinyanId: (state) => state.me?.adminMinyanIds?.[0] ?? null,
    effectiveMinyanId: (state) => state.activeMinyanId ?? state.me?.minyanIds?.[0] ?? null,
    effectiveAdminMinyanId: (state) => state.activeAdminMinyanId ?? state.me?.adminMinyanIds?.[0] ?? null,
    shulId: (state) => state.me?.shulId ?? 1,
  },
  actions: {
    async loadMe() {
      const { currentUser, signOut } = useAuth()
      if (!currentUser.value) {
        this.me = null
        return
      }
      this.loading = true
      this.error = null
      try {
        const api = useApi()
        this.me = await api.get<Me>('/me')
        this._restoreFromStorage()
      } catch (e) {
        this.me = null
        this.error = e instanceof Error ? e.message : 'Failed to load profile'
        // Auth failure: Firebase has a session but the backend won't issue
        // one (no invitation, suspended, expired token). Sign out of Firebase
        // so the UI doesn't sit in a ghost-auth state — every page would
        // otherwise see currentUser=truthy + me=null and render misleading
        // empty data ("no upcoming", "no bids yet") or sign-in prompts.
        const status = (e as { status?: number } | null | undefined)?.status
        if (status === 401 || status === 403) {
          try { await signOut() } catch { /* ignore */ }
        }
      } finally {
        this.loading = false
      }
    },

    setActiveMinyan(id: number) {
      if (!this.me?.minyanIds.includes(id)) return
      this.activeMinyanId = id
      if (import.meta.client) localStorage.setItem(ACTIVE_MINYAN_KEY, String(id))
    },

    setActiveAdminMinyan(id: number) {
      if (!this.me?.adminMinyanIds.includes(id)) return
      this.activeAdminMinyanId = id
      if (import.meta.client) localStorage.setItem(ACTIVE_ADMIN_MINYAN_KEY, String(id))
    },

    _restoreFromStorage() {
      if (!import.meta.client || !this.me) return
      const stored = localStorage.getItem(ACTIVE_MINYAN_KEY)
      const storedId = stored ? Number(stored) : NaN
      if (Number.isFinite(storedId) && this.me.minyanIds.includes(storedId)) {
        this.activeMinyanId = storedId
      } else {
        // Stored minyan was revoked, deleted, or never set — pick a deterministic
        // default (the first minyan the user is a member of) and persist it,
        // so subsequent requests don't fall back to the interceptor's guess.
        const fallback = this.me.minyanIds[0] ?? null
        this.activeMinyanId = fallback
        if (fallback != null) localStorage.setItem(ACTIVE_MINYAN_KEY, String(fallback))
        else localStorage.removeItem(ACTIVE_MINYAN_KEY)
      }
      const adminStored = localStorage.getItem(ACTIVE_ADMIN_MINYAN_KEY)
      const adminStoredId = adminStored ? Number(adminStored) : NaN
      if (Number.isFinite(adminStoredId) && this.me.adminMinyanIds.includes(adminStoredId)) {
        this.activeAdminMinyanId = adminStoredId
      } else {
        const adminFallback = this.me.adminMinyanIds[0] ?? null
        this.activeAdminMinyanId = adminFallback
        if (adminFallback != null) localStorage.setItem(ACTIVE_ADMIN_MINYAN_KEY, String(adminFallback))
        else localStorage.removeItem(ACTIVE_ADMIN_MINYAN_KEY)
      }
    },

    async updateProfile(payload: { firstName?: string; lastName?: string }) {
      const api = useApi()
      await api.put('/me', payload)
      await this.loadMe()
    },

    /**
     * Permission set the user holds in {@code minyanId}. Returns an empty array
     * for unknown minyanim. The matrix lives server-side; this just reads what
     * the /me payload reported, so the client never reimplements the rules.
     */
    permissionsFor(minyanId: number | null | undefined): string[] {
      if (minyanId == null || !this.me) return []
      return this.me.permissions?.[String(minyanId)] ?? []
    },

    /**
     * Permission set the user holds at the shul scope (structural authority).
     * Independent of {@link permissionsFor}, which is per-minyan.
     */
    permissionsForShul(shulId: number | null | undefined): string[] {
      if (shulId == null || !this.me) return []
      return this.me.shulPermissions?.[String(shulId)] ?? []
    },

    /** True iff the caller is shul admin of {@code shulId}. */
    isShulAdminOf(shulId: number | null | undefined): boolean {
      if (shulId == null || !this.me) return false
      return this.me.shulRoles?.[String(shulId)] === 'shul_admin'
    },

    clear() {
      this.me = null
      this.error = null
      this.activeMinyanId = null
      this.activeAdminMinyanId = null
    },
  },
})
