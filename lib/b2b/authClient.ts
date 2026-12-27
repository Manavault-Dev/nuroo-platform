import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut as firebaseSignOut,
  onAuthStateChanged,
  GoogleAuthProvider,
  signInWithPopup,
  setPersistence,
  updateProfile,
  indexedDBLocalPersistence,
  browserSessionPersistence,
  User,
  UserCredential,
} from 'firebase/auth'
import { auth } from '@/lib/firebase/config'
import { apiClient } from './api'

// Bumped on every explicit sign-in/register/sign-out attempt. A page-local
// post-auth flow (fetch profile, cache it, redirect) captures the epoch via
// beginAuthAttempt() before starting, then compares it again right before
// writing the cache / navigating. If a newer sign-in or an explicit sign-out
// happened in the meantime, this attempt is stale and must not clobber the
// now-active session — this is what closes the "log into A, log out, log
// into B, but it lands back on A" race when A's slow /me request resolves
// after B has already signed in.
let authEpoch = 0

export function getAuthEpoch(): number {
  return authEpoch
}

export function beginAuthAttempt(): number {
  return ++authEpoch
}

// IMPORTANT: any caller of signIn/register/signInWithGoogle that does its own
// post-auth work (fetch profile, write a cache, redirect) MUST call
// beginAuthAttempt() first and check getAuthEpoch() against that value before
// each side effect — see login/page.tsx and register/page.tsx. Skipping this
// reopens the stale-session race described above.

/**
 * Whether the next sign-in outlives the browser window ("Remember me"). Leaves someone who is
 * already signed in as they are.
 */
export async function setRememberMe(remember: boolean): Promise<void> {
  if (!auth || auth.currentUser) return
  const persistence = remember ? indexedDBLocalPersistence : browserSessionPersistence
  // Never let a browser that refuses storage block the sign-in itself.
  await setPersistence(auth, persistence).catch(() => undefined)
}

export async function signIn(email: string, password: string): Promise<UserCredential> {
  if (!auth) {
    throw new Error('Firebase Auth is not initialized. Please configure Firebase in .env.local')
  }
  const authInstance = auth
  return signInWithEmailAndPassword(authInstance, email, password)
}

export async function register(
  email: string,
  password: string,
  name: string
): Promise<UserCredential> {
  if (!auth) {
    throw new Error('Firebase Auth is not initialized. Please configure Firebase in .env.local')
  }
  const authInstance = auth
  const credential = await createUserWithEmailAndPassword(authInstance, email, password)
  // Kept on the account until there is an organization to put it on: see saveRegistrationName.
  if (name.trim()) {
    await updateProfile(credential.user, { displayName: name.trim() }).catch(() => undefined)
  }
  return credential
}

export async function signInWithGoogle(): Promise<UserCredential> {
  if (!auth) {
    throw new Error('Firebase Auth is not initialized. Please configure Firebase in .env.local')
  }
  const provider = new GoogleAuthProvider()
  provider.addScope('email')
  provider.addScope('profile')
  // Force account selection so users can switch accounts
  provider.setCustomParameters({ prompt: 'select_account' })
  return signInWithPopup(auth, provider)
}

export async function signOut(): Promise<void> {
  beginAuthAttempt()
  if (!auth) {
    return
  }
  const authInstance = auth
  await firebaseSignOut(authInstance)
  // Clear token from localStorage
  apiClient.setToken(null)
}

export function getCurrentUser(): User | null {
  return auth?.currentUser || null
}

export async function getIdToken(forceRefresh = false): Promise<string | null> {
  if (!auth) {
    return null
  }
  const user = auth.currentUser
  if (!user) return null
  return user.getIdToken(forceRefresh)
}

export function onAuthChange(callback: (user: User | null) => void) {
  if (!auth) {
    callback(null)
    return () => {
      /* noop unsubscribe when auth is null */
    }
  }
  const authInstance = auth
  return onAuthStateChanged(authInstance, callback)
}
