/**
 * Who said they were signing up, carried from the first step of registration to onboarding.
 * Kept in sessionStorage so it survives the redirects that follow a new sign-in.
 */
export type SignupKind = 'specialist' | 'development_center'

const KEY = 'nuroo:signup-kind'

export function saveSignupKind(kind: SignupKind): void {
  try {
    sessionStorage.setItem(KEY, kind)
  } catch {
    // Storage can be blocked; onboarding then simply asks again.
  }
}

export function readSignupKind(): SignupKind | null {
  try {
    const kind = sessionStorage.getItem(KEY)
    return kind === 'specialist' || kind === 'development_center' ? kind : null
  } catch {
    return null
  }
}
