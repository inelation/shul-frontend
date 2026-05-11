export class ApiError extends Error {
  constructor(message: string, public status: number, public body: unknown) {
    super(message)
  }
}

export class SessionExpiredError extends Error {
  readonly reason: unknown
  constructor(reason?: unknown) {
    super('Session expired, please sign in again')
    this.reason = reason
  }
}

// When apiBase is configured for `localhost`/`127.0.0.1` but the page is loaded
// from a different host (e.g. a LAN IP from a phone), rewrite the host to match
// `window.location.hostname` so dev access works without per-device .env edits.
function resolveBase(raw: string): string {
  if (!import.meta.client) return raw
  try {
    const u = new URL(raw)
    if ((u.hostname === 'localhost' || u.hostname === '127.0.0.1')
        && window.location.hostname !== u.hostname) {
      u.hostname = window.location.hostname
      return u.toString().replace(/\/$/, '')
    }
  } catch { /* fall through, return raw */ }
  return raw
}

/**
 * Where the X-Minyan-Id header value comes from. A literal number locks the
 * api instance to one minyan for its lifetime (right for member-facing
 * pages that target a specific minyan). A getter is re-evaluated on every
 * request so the header tracks reactive state — required for the admin
 * tab strip, where switching minyanim must redirect subsequent calls
 * without recreating the api instance.
 */
type MinyanIdSource = number | null | (() => number | null | undefined)

export function useApi(opts?: { minyanId?: MinyanIdSource }) {
  const config = useRuntimeConfig()
  const base = resolveBase(config.public.apiBase as string)

  async function authHeaders(): Promise<Record<string, string>> {
    if (!import.meta.client) return {}
    const { getIdToken, currentUser } = useAuth()
    // No signed-in user yet — proceed without an Authorization header so
    // truly-public endpoints still work; protected endpoints will 401 normally.
    if (!currentUser.value) return {}
    let token: string | null
    try {
      token = await getIdToken()
    } catch (e) {
      // We *had* a Firebase user, but the SDK refused to mint a token
      // (clock skew, revoked session, network hiccup). Surface that
      // distinctly so callers can route to /login instead of seeing an
      // opaque 401.
      throw new SessionExpiredError(e)
    }
    return token ? { Authorization: `Bearer ${token}` } : {}
  }

  function minyanHeader(): Record<string, string> {
    const raw = opts?.minyanId
    const id = typeof raw === 'function' ? raw() : raw
    if (id) return { 'X-Minyan-Id': String(id) }
    if (!import.meta.client) return {}
    try {
      const session = useSessionStore()
      const effective = session.effectiveMinyanId
      return effective ? { 'X-Minyan-Id': String(effective) } : {}
    } catch {
      return {}
    }
  }

  async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(init.headers as Record<string, string> | undefined),
      ...(await authHeaders()),
      ...minyanHeader(),
    }
    const res = await fetch(`${base}${path}`, { ...init, headers })
    const text = await res.text()
    const body: unknown = text ? JSON.parse(text) : null
    if (!res.ok) {
      const msg =
        (body && typeof body === 'object' && 'error' in body && typeof (body as { error: unknown }).error === 'string')
          ? (body as { error: string }).error
          : res.statusText
      throw new ApiError(msg, res.status, body)
    }
    return body as T
  }

  return {
    get: <T>(path: string) => request<T>(path, { method: 'GET' }),
    post: <T>(path: string, payload?: unknown) =>
      request<T>(path, { method: 'POST', body: payload ? JSON.stringify(payload) : undefined }),
    put: <T>(path: string, payload?: unknown) =>
      request<T>(path, { method: 'PUT', body: payload ? JSON.stringify(payload) : undefined }),
    patch: <T>(path: string, payload?: unknown) =>
      request<T>(path, { method: 'PATCH', body: payload ? JSON.stringify(payload) : undefined }),
    del: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
  }
}
