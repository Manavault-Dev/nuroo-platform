'use client'

import { useState, FormEvent } from 'react'
import { useRouter, Link } from '@/i18n/navigation'
import { useSearchParams } from 'next/navigation'
import {
  signIn,
  signInWithGoogle,
  signOut as signOutB2B,
  beginAuthAttempt,
  getAuthEpoch,
  setRememberMe,
} from '@/lib/b2b/authClient'
import { ApiError, apiClient } from '@/lib/b2b/api'
import { useTranslations } from 'next-intl'
import { AuthShell } from '@/components/b2b/auth/AuthShell'
import { PasswordInput } from '@/components/b2b/auth/PasswordInput'
import {
  ErrorBanner,
  GoogleButton,
  inputClass,
  LABEL,
  OrDivider,
  PRIMARY_BUTTON,
} from '@/components/b2b/auth/parts'
import { resolvePostLoginPath } from '@/src/config/routes'
import { getDefaultOrgId, writeCachedProfile } from '@/lib/b2b/profileCache'

export default function LoginPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const t = useTranslations('b2b.login')
  const tCommon = useTranslations('b2b.common')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [googleLoading, setGoogleLoading] = useState(false)
  // Ticked by default: that is how sign-in behaved before there was a box.
  const [remember, setRemember] = useState(true)

  const finishLogin = async (
    idToken: string,
    user: { uid: string; email: string | null },
    myEpoch: number
  ): Promise<boolean> => {
    // Check BEFORE mutating any shared state — a newer sign-in or an explicit
    // sign-out may have already happened while signIn()/getIdToken() was
    // resolving. Setting the token first and only checking afterwards would
    // let a stale attempt overwrite the active session's token even though
    // its own cache-write/redirect below gets correctly skipped.
    if (myEpoch !== getAuthEpoch()) {
      return false
    }

    apiClient.setToken(idToken)

    const profile = await apiClient.getMe().catch(async (err: unknown) => {
      if (err instanceof ApiError && err.code === 'PARENT_ACCOUNT') {
        setError(t('parentAccountError'))
        await signOutB2B()
        return null
      }

      throw err
    })

    if (!profile) {
      return false
    }

    // Check again — a newer sign-in or an explicit sign-out may have happened
    // while getMe() was in flight.
    if (myEpoch !== getAuthEpoch()) {
      return false
    }

    writeCachedProfile(user, profile, getDefaultOrgId(profile))
    router.replace(resolvePostLoginPath(profile, searchParams.get('redirect')))
    return true
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (loading) return

    setError('')
    setLoading(true)
    const myEpoch = beginAuthAttempt()

    try {
      await setRememberMe(remember)
      const userCredential = await signIn(email, password)
      const idToken = await userCredential.user.getIdToken()
      const completed = await finishLogin(
        idToken,
        {
          uid: userCredential.user.uid,
          email: userCredential.user.email,
        },
        myEpoch
      )
      if (!completed) setLoading(false)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t('signInError'))
      setLoading(false)
    }
  }

  const handleGoogleSignIn = async () => {
    if (googleLoading) return
    setError('')
    setGoogleLoading(true)
    const myEpoch = beginAuthAttempt()

    try {
      // Not awaited: the Google window has to open straight from the click.
      void setRememberMe(remember)
      const userCredential = await signInWithGoogle()
      const idToken = await userCredential.user.getIdToken()
      const completed = await finishLogin(
        idToken,
        {
          uid: userCredential.user.uid,
          email: userCredential.user.email,
        },
        myEpoch
      )
      if (!completed) setGoogleLoading(false)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : ''
      // User closing the popup is not an error
      if (!msg.includes('popup-closed') && !msg.includes('cancelled')) {
        setError(t('googleError'))
      }
      setGoogleLoading(false)
    }
  }

  const isAnyLoading = loading || googleLoading

  return (
    <AuthShell
      headline={t('headline')}
      accent={t('accent')}
      lead={t('lead')}
      proof
      phoneIntro
      prompt={t('noAccount')}
      linkLabel={t('register')}
      linkHref="/b2b/register"
    >
      <h1 className="sr-only text-2xl font-semibold lg:not-sr-only lg:mb-5">{t('title')}</h1>
      <ErrorBanner>{error}</ErrorBanner>

      <GoogleButton
        label={t('googleSignIn')}
        loading={googleLoading}
        disabled={isAnyLoading}
        onClick={handleGoogleSignIn}
      />
      <OrDivider label={t('orContinueWith')} />

      {/* Email / password form */}
      <form className="space-y-4" onSubmit={handleSubmit}>
        <div>
          <label htmlFor="email" className={LABEL}>
            {t('email')}
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={inputClass()}
            placeholder="name@mail.com"
          />
        </div>

        <div>
          <label htmlFor="password" className={LABEL}>
            {t('password')}
          </label>
          <PasswordInput
            id="password"
            autoComplete="current-password"
            value={password}
            onChange={setPassword}
            placeholder={t('passwordPlaceholder')}
          />
        </div>

        <div className="flex items-center justify-between gap-4">
          <label className="flex min-h-[32px] cursor-pointer items-center gap-2 text-sm text-[#4b524f]">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => {
                setRemember(e.target.checked)
                // Applied now, so the Google window can open without a pause.
                void setRememberMe(e.target.checked)
              }}
              className="h-4 w-4 cursor-pointer accent-[#35695b]"
            />
            {t('remember')}
          </label>
          <Link
            href="/b2b/forgot-password"
            className="text-sm font-semibold text-[#35695b] hover:underline"
          >
            {t('forgotPassword')}
          </Link>
        </div>

        <button type="submit" disabled={isAnyLoading} className={PRIMARY_BUTTON}>
          {loading ? tCommon('loading') : t('signIn')}
        </button>
      </form>
    </AuthShell>
  )
}
