export type SseHandlers = {
  onEvent?: (eventName: string, data: unknown) => void
  onOpen?: () => void
  onError?: (err: Event) => void
}

// Mirror of useApi.resolveBase: rewrite a localhost/127.0.0.1 backend URL
// to match the page's current hostname so the same dev backend reachable
// at localhost from the dev machine is also reachable from a phone on the
// LAN (e.g. 192.168.x.x:3000). Without this, EventSource on a mobile
// device tries to open localhost:9090 on the *mobile* device and silently
// fails — bids never propagate across machines.
function resolveSseHost(raw: string): string {
  if (!import.meta.client) return raw
  try {
    const u = new URL(raw)
    if ((u.hostname === 'localhost' || u.hostname === '127.0.0.1')
        && window.location.hostname !== u.hostname) {
      u.hostname = window.location.hostname
      return u.toString().replace(/\/$/, '')
    }
  } catch { /* fall through */ }
  return raw
}

export function useSse(urlRef: () => string | null, handlers: SseHandlers) {
  let es: EventSource | null = null
  let retry = 0
  let closed = false
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null

  function clearTimer() {
    if (reconnectTimer) {
      clearTimeout(reconnectTimer)
      reconnectTimer = null
    }
  }

  // EventSource cannot set request headers, so the Firebase ID token rides
  // as ?access_token= (the standard SSE auth path; backend accepts it via
  // DefaultBearerTokenResolver.setAllowUriQueryParameter(true)). The token
  // is fetched fresh on every (re)connect so a long-lived stream survives
  // the ~1h Firebase ID token expiry.
  async function buildAuthedUrl(base: string): Promise<string | null> {
    const { getIdToken, currentUser } = useAuth()
    if (!currentUser.value) return null
    let token: string | null = null
    try {
      token = await getIdToken()
    } catch {
      return null
    }
    if (!token) return null
    const resolved = resolveSseHost(base)
    const sep = resolved.includes('?') ? '&' : '?'
    return `${resolved}${sep}access_token=${encodeURIComponent(token)}`
  }

  async function connect() {
    if (closed) return
    const base = urlRef()
    if (!base) return
    const url = await buildAuthedUrl(base)
    // Late-arriving close()/URL-change between await and resume: bail out
    // rather than open a stream that nobody is listening on.
    if (closed || urlRef() !== base) return
    if (!url) return
    const self = new EventSource(url)
    es = self
    self.onopen = () => {
      if (es !== self) return
      retry = 0
      handlers.onOpen?.()
    }
    self.onerror = (err) => {
      // A late error from a connection that has already been replaced or
      // explicitly closed must not touch shared state or schedule a reconnect.
      if (es !== self) {
        self.close()
        return
      }
      handlers.onError?.(err)
      self.close()
      es = null
      if (closed) return
      const delay = Math.min(1000 * 2 ** retry, 15000)
      retry++
      reconnectTimer = setTimeout(connect, delay)
    }
    self.onmessage = (e) => {
      if (es !== self) return
      try {
        handlers.onEvent?.('message', JSON.parse(e.data))
      } catch {
        handlers.onEvent?.('message', e.data)
      }
    }
    const wrap = (name: string) => (e: MessageEvent) => {
      if (es !== self) return
      try {
        handlers.onEvent?.(name, JSON.parse(e.data))
      } catch {
        handlers.onEvent?.(name, e.data)
      }
    }
    self.addEventListener('lot_update', wrap('lot_update') as EventListener)
    self.addEventListener('ping', wrap('ping') as EventListener)
  }

  function close() {
    closed = true
    clearTimer()
    es?.close()
    es = null
  }

  function reconnect() {
    clearTimer()
    closed = false
    es?.close()
    es = null
    retry = 0
    connect()
  }

  onMounted(() => {
    if (import.meta.client) {
      connect()
      watch(urlRef, () => reconnect())
    }
  })
  onBeforeUnmount(close)

  return { close }
}
