import {
  GoogleAuthProvider,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signInWithPopup,
  signInWithRedirect,
  signOut as fbSignOut,
  onIdTokenChanged,
  type ConfirmationResult,
  type User,
} from 'firebase/auth'

// signInWithRedirect is fragile in modern mobile browsers (storage partitioning
// loses the cross-origin handoff with the firebaseapp.com auth handler). Try
// popup first — it works on most desktop and Android Chrome — and only fall
// back to redirect when the popup itself is blocked.
const POPUP_FAILURE_CODES = new Set([
  'auth/popup-blocked',
  'auth/popup-closed-by-user',
  'auth/cancelled-popup-request',
  'auth/operation-not-supported-in-this-environment',
])

const currentUser = ref<User | null>(null)
const authReady = ref(false)
let listenerBound = false

export function useAuth() {
  const { $firebaseAuth } = useNuxtApp()
  const auth = $firebaseAuth as import('firebase/auth').Auth

  if (!listenerBound && import.meta.client) {
    listenerBound = true
    onIdTokenChanged(auth, (u) => {
      currentUser.value = u
      authReady.value = true
    })
  }

  async function signInWithGoogle() {
    const provider = new GoogleAuthProvider()
    try {
      await signInWithPopup(auth, provider)
    } catch (e) {
      const code = (e as { code?: string })?.code
      if (code && POPUP_FAILURE_CODES.has(code)) {
        await signInWithRedirect(auth, provider)
        return
      }
      throw e
    }
  }

  async function startPhoneSignIn(phoneNumber: string, containerId: string): Promise<ConfirmationResult> {
    const verifier = new RecaptchaVerifier(auth, containerId, { size: 'invisible' })
    return signInWithPhoneNumber(auth, phoneNumber, verifier)
  }

  async function signOut() {
    await fbSignOut(auth)
  }

  async function getIdToken(): Promise<string | null> {
    const u = auth.currentUser
    if (!u) return null
    return u.getIdToken()
  }

  return {
    currentUser: readonly(currentUser),
    authReady: readonly(authReady),
    signInWithGoogle,
    startPhoneSignIn,
    signOut,
    getIdToken,
  }
}
