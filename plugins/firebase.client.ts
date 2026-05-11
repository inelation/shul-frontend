import { initializeApp, getApps, type FirebaseApp } from 'firebase/app'
import { getAuth, getRedirectResult, type Auth } from 'firebase/auth'

// Shared diagnostic state populated by getRedirectResult on app boot.
// Surfaced on-screen by /login when ?debug is present, since mobile lacks
// easy console access.
export type RedirectDiag = {
  state: 'pending' | 'restored' | 'none' | 'error'
  detail?: string
}
export const redirectDiag = reactive<RedirectDiag>({ state: 'pending' })

export default defineNuxtPlugin(() => {
  const config = useRuntimeConfig()
  const options = {
    apiKey: config.public.firebaseApiKey as string,
    authDomain: config.public.firebaseAuthDomain as string,
    projectId: config.public.firebaseProjectId as string,
    appId: config.public.firebaseAppId as string,
  }

  const app: FirebaseApp = getApps()[0] ?? initializeApp(options)
  const auth: Auth = getAuth(app)

  getRedirectResult(auth)
    .then((result) => {
      if (result?.user) {
        redirectDiag.state = 'restored'
        redirectDiag.detail = `uid=${result.user.uid}`
        console.info('[firebase] redirect sign-in restored user', result.user.uid)
      } else {
        redirectDiag.state = 'none'
        redirectDiag.detail = `currentUser=${auth.currentUser?.uid ?? 'null'}`
        console.info('[firebase] no pending redirect result', redirectDiag.detail)
      }
    })
    .catch((err) => {
      redirectDiag.state = 'error'
      redirectDiag.detail = `${(err as { code?: string })?.code ?? ''} ${(err as Error)?.message ?? String(err)}`.trim()
      console.error('[firebase] redirect sign-in returned an error', err)
    })

  return {
    provide: {
      firebaseApp: app,
      firebaseAuth: auth,
    },
  }
})
