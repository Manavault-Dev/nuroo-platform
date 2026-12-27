'use client'

import { useEffect, useState, FormEvent, Suspense } from 'react'
import { useRouter, Link } from '@/i18n/navigation'
import { useSearchParams } from 'next/navigation'
import { register, signInWithGoogle, beginAuthAttempt, getAuthEpoch } from '@/lib/b2b/authClient'
import { apiClient } from '@/lib/b2b/api'
import { useTranslations } from 'next-intl'
import { AlertCircle, Check, CheckCircle2 } from 'lucide-react'
import { clsx } from 'clsx'
import { AuthShell } from '@/components/b2b/auth/AuthShell'
import { KindStep } from '@/components/b2b/auth/KindStep'
import { PasswordInput } from '@/components/b2b/auth/PasswordInput'
import {
  ErrorBanner,
  FieldError,
  GoogleButton,
  inputClass,
  LABEL,
  OrDivider,
  PRIMARY_BUTTON,
  Steps,
} from '@/components/b2b/auth/parts'
import { useAuth } from '@/lib/b2b/AuthContext'
import { isStrongPassword, passwordScore } from '@/lib/b2b/passwordRules'
import { saveRegistrationName } from '@/lib/b2b/registrationName'
import { saveSignupKind, type SignupKind } from '@/lib/b2b/signupKind'
import { getWorkspacePath, type B2bOrgMembership } from '@/src/config/routes'

const CURRENT_VERSIONS = { PUBLIC_OFFER: '1.0', PRIVACY_POLICY: '1.0', LEGAL_REPRESENTATIVE: '1.0' }

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

type FieldErrors = Partial<Record<'name' | 'email' | 'password' | 'legal', string>>

function legalLink(href: string) {
  return function LegalLink(chunks: React.ReactNode) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="font-medium text-[#35695b] underline"
        onClick={(e) => e.stopPropagation()}
      >
        {chunks}
      </a>
    )
  }
}

function RegisterForm() {
  const t = useTranslations('b2b.register')
  const router = useRouter()
  const searchParams = useSearchParams()
  const inviteCodeParam = searchParams.get('invite') || searchParams.get('code') || ''
  const { refreshProfile } = useAuth()

  // Someone with an invite link has nothing to choose: the invite decides their role.
  const [step, setStep] = useState<'kind' | 'details'>(inviteCodeParam ? 'details' : 'kind')
  const [kind, setKind] = useState<SignupKind | null>(null)
  const [showInvite, setShowInvite] = useState(Boolean(inviteCodeParam))
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [inviteCode, setInviteCode] = useState(inviteCodeParam)
  // Who the invite link is for: undefined while checking, null when the code is
  // not valid, otherwise the organization and role it grants.
  const [invitePreview, setInvitePreview] = useState<
    { orgName: string; role: string } | null | undefined
  >(inviteCodeParam ? undefined : null)
  const [legalAccepted, setLegalAccepted] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [emailTaken, setEmailTaken] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [googleLoading, setGoogleLoading] = useState(false)

  useEffect(() => {
    if (!inviteCodeParam) return
    let cancelled = false
    apiClient.previewInvite(inviteCodeParam).then((preview) => {
      if (!cancelled) setInvitePreview(preview)
    })
    return () => {
      cancelled = true
    }
  }, [inviteCodeParam])

  const clearError = (field: keyof FieldErrors) => {
    setFieldErrors((current) => ({ ...current, [field]: undefined }))
    if (field === 'email') setEmailTaken(false)
  }

  /** Record legal consent after successful auth */
  const recordLegalConsent = async () => {
    await Promise.allSettled([
      apiClient.acceptConsent('PUBLIC_OFFER', CURRENT_VERSIONS.PUBLIC_OFFER, 'ru'),
      apiClient.acceptConsent('PRIVACY_POLICY', CURRENT_VERSIONS.PRIVACY_POLICY, 'ru'),
      apiClient.acceptConsent('LEGAL_REPRESENTATIVE', CURRENT_VERSIONS.LEGAL_REPRESENTATIVE, 'ru'),
    ])
  }

  /** Shared post-auth flow: accept an invite if present, then redirect */
  const handlePostAuth = async (
    userCredential: Awaited<ReturnType<typeof register>>,
    myEpoch: number
  ) => {
    // Check BEFORE mutating any shared state or writing consent records — a
    // newer sign-in/register or an explicit sign-out may have already
    // happened while register()/signInWithGoogle() was resolving.
    if (myEpoch !== getAuthEpoch()) return

    const idToken = await userCredential.user.getIdToken()
    apiClient.setToken(idToken)

    // Record legal consent — MUST happen before any workspace access
    await recordLegalConsent()

    // Check again — a newer sign-in/register or an explicit sign-out may have
    // happened while the above awaits were in flight.
    if (myEpoch !== getAuthEpoch()) return

    if (inviteCode.trim()) {
      try {
        const result = await apiClient.acceptInvite(inviteCode.trim())
        apiClient.clearCache()
        const refreshedToken = await userCredential.user.getIdToken(true)
        apiClient.setToken(refreshedToken)
        await saveRegistrationName()
        await refreshProfile({ force: true })

        if (myEpoch !== getAuthEpoch()) return

        const membership: B2bOrgMembership = {
          orgId: result.orgId,
          role: result.role === 'specialist' ? 'specialist' : 'admin',
        }
        router.push(getWorkspacePath(membership))
        return
      } catch (acceptError: unknown) {
        throw new Error(
          acceptError instanceof Error ? acceptError.message : t('errorJoinOrganization')
        )
      }
    }

    router.push('/b2b/onboarding')
  }

  const rememberKind = () => {
    if (kind && !inviteCode.trim()) saveSignupKind(kind)
  }

  const handleGoogleSignIn = async () => {
    if (googleLoading) return
    if (!legalAccepted) {
      setFieldErrors((current) => ({ ...current, legal: t('errorLegal') }))
      return
    }
    setError('')
    setGoogleLoading(true)
    rememberKind()
    const myEpoch = beginAuthAttempt()

    try {
      const userCredential = await signInWithGoogle()
      await handlePostAuth(userCredential, myEpoch)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : ''
      if (!msg.includes('popup-closed') && !msg.includes('cancelled')) {
        setError(msg || t('googleError'))
      }
      setGoogleLoading(false)
    }
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    setEmailTaken(false)

    const invalid: FieldErrors = {}
    if (!name.trim()) invalid.name = t('errorName')
    if (!EMAIL.test(email)) invalid.email = t('errorValidEmail')
    if (!isStrongPassword(password)) invalid.password = t('errorPasswordLength')
    if (!legalAccepted) invalid.legal = t('errorLegal')
    setFieldErrors(invalid)
    if (Object.keys(invalid).length) return

    setLoading(true)
    rememberKind()
    const myEpoch = beginAuthAttempt()

    try {
      const userCredential = await register(email, password, name)
      await handlePostAuth(userCredential, myEpoch)
    } catch (err: unknown) {
      const firebaseError = err as { code?: string; message?: string }
      switch (firebaseError.code) {
        case 'auth/email-already-in-use':
          setEmailTaken(true)
          break
        case 'auth/invalid-email':
          setFieldErrors({ email: t('errorInvalidEmail') })
          break
        case 'auth/weak-password':
          setFieldErrors({ password: t('errorWeakPassword') })
          break
        case 'auth/operation-not-allowed':
          setError(t('errorOperationNotAllowed'))
          break
        default:
          setError(firebaseError.message || t('errorCreateAccount'))
      }
    } finally {
      setLoading(false)
    }
  }

  const isAnyLoading = loading || googleLoading
  const score = passwordScore(password)
  const invited = Boolean(invitePreview)
  const emailError = emailTaken ? t('errorEmailInUse') : fieldErrors.email

  return (
    <AuthShell
      headline={t('headline')}
      accent={t('accent')}
      lead={t('lead')}
      proof
      prompt={t('hasAccount')}
      linkLabel={t('signIn')}
      linkHref="/b2b/login"
    >
      {step === 'kind' ? (
        <KindStep
          kind={kind}
          onSelect={setKind}
          onContinue={() => setStep('details')}
          onInvite={() => {
            setShowInvite(true)
            setStep('details')
          }}
        />
      ) : (
        <div>
          {!inviteCodeParam && (
            <>
              <button
                type="button"
                onClick={() => setStep('kind')}
                className="mb-3 text-sm font-semibold text-[#35695b] hover:underline"
              >
                ← {t('back')}
              </button>
              <Steps current={2} total={2} label={t('step', { n: 2, total: 2 })} />
            </>
          )}
          {invitePreview ? (
            <>
              <h1 className="text-2xl font-semibold">
                {t('invitedTitle', { orgName: invitePreview.orgName })}
              </h1>
              <p className="mt-2 text-[15px] leading-relaxed text-[#6b736f]">
                {invitePreview.role === 'org_admin'
                  ? t('invitedSubtitleAdmin')
                  : t('invitedSubtitleSpecialist')}
              </p>
            </>
          ) : (
            <h1 className="text-2xl font-semibold">{t('detailsTitle')}</h1>
          )}

          <form className="mt-5 space-y-4" onSubmit={handleSubmit} noValidate>
            <ErrorBanner>{error}</ErrorBanner>

            <div>
              <label htmlFor="name" className={LABEL}>
                {t('fullName')}
              </label>
              <input
                id="name"
                name="name"
                type="text"
                autoComplete="name"
                required
                value={name}
                onChange={(e) => {
                  setName(e.target.value)
                  clearError('name')
                }}
                className={inputClass(Boolean(fieldErrors.name))}
                placeholder={t('namePlaceholder')}
                aria-invalid={Boolean(fieldErrors.name) || undefined}
                aria-describedby={fieldErrors.name ? 'name-error' : undefined}
              />
              <FieldError id="name-error">{fieldErrors.name}</FieldError>
            </div>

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
                onChange={(e) => {
                  setEmail(e.target.value)
                  clearError('email')
                }}
                className={inputClass(Boolean(emailError))}
                placeholder="name@mail.com"
                aria-invalid={Boolean(emailError) || undefined}
                aria-describedby={emailError ? 'email-error' : undefined}
              />
              <FieldError id="email-error">
                {emailError && (
                  <>
                    {emailError}
                    {emailTaken && (
                      <>
                        {' '}
                        <Link href="/b2b/login" className="font-semibold underline">
                          {t('signIn')}
                        </Link>
                      </>
                    )}
                  </>
                )}
              </FieldError>
            </div>

            <div>
              <label htmlFor="password" className={LABEL}>
                {t('password')}
              </label>
              <PasswordInput
                id="password"
                autoComplete="new-password"
                value={password}
                onChange={(value) => {
                  setPassword(value)
                  clearError('password')
                }}
                placeholder={t('passwordPlaceholder')}
                invalid={Boolean(fieldErrors.password)}
                describedBy={fieldErrors.password ? 'password-error' : undefined}
              />
              <FieldError id="password-error">{fieldErrors.password}</FieldError>
              {score > 0 && (
                <div className="mt-2">
                  <div className="grid grid-cols-4 gap-1.5" aria-hidden="true">
                    {[1, 2, 3, 4].map((n) => (
                      <span
                        key={n}
                        className={clsx(
                          'h-1 rounded-full',
                          n > score ? 'bg-[#e2e2dd]' : score === 1 ? 'bg-[#c4453a]' : 'bg-[#35695b]'
                        )}
                      />
                    ))}
                  </div>
                  <p
                    className={clsx(
                      'mt-1 text-xs',
                      score === 1 ? 'text-[#b23a30]' : 'text-[#35695b]'
                    )}
                  >
                    {t(`strength${score}`)}
                  </p>
                </div>
              )}
            </div>

            {invited ? (
              <p className="flex items-center gap-2 rounded-2xl border border-[#bcdccf] bg-[#e4efeb] px-4 py-3 text-sm text-[#245446]">
                <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
                {t('inviteApplied')}
              </p>
            ) : showInvite ? (
              <div>
                {inviteCodeParam && invitePreview === null && (
                  <p
                    role="alert"
                    className="mb-3 flex items-start gap-2 rounded-2xl border border-[#ecd9a8] bg-[#fbf3dc] px-4 py-3 text-sm text-[#7a5a0c]"
                  >
                    <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                    {t('inviteInvalid')}
                  </p>
                )}
                <label htmlFor="inviteCode" className={LABEL}>
                  {t('inviteCode')}{' '}
                  <span className="font-normal text-[#7c8581]">{t('inviteCodeOptional')}</span>
                </label>
                <input
                  id="inviteCode"
                  name="inviteCode"
                  type="text"
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                  className={clsx(inputClass(), 'uppercase')}
                  placeholder={t('inviteCodePlaceholder')}
                />
                <p className="mt-1.5 text-xs text-[#7c8581]">{t('inviteCodeHint')}</p>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowInvite(true)}
                className="text-sm font-semibold text-[#35695b] hover:underline"
              >
                {t('haveInvite')}
              </button>
            )}

            {/* Legal consent — required, not pre-checked */}
            <div>
              <label className="flex cursor-pointer items-start gap-3">
                <span className="relative mt-0.5 h-[18px] w-[18px] shrink-0">
                  <input
                    type="checkbox"
                    id="legalAccepted"
                    checked={legalAccepted}
                    onChange={(e) => {
                      setLegalAccepted(e.target.checked)
                      clearError('legal')
                    }}
                    className={clsx(
                      'peer h-full w-full cursor-pointer appearance-none rounded-[5px] border bg-white checked:border-[#35695b] checked:bg-[#35695b] focus-visible:ring-2 focus-visible:ring-[#35695b] focus-visible:ring-offset-2',
                      fieldErrors.legal ? 'border-[#c4453a]' : 'border-[#cfcfc8]'
                    )}
                    aria-required="true"
                    aria-describedby={fieldErrors.legal ? 'legal-error' : undefined}
                  />
                  <Check
                    className="pointer-events-none absolute inset-0.5 hidden h-3.5 w-3.5 text-white peer-checked:block"
                    aria-hidden="true"
                  />
                </span>
                <span className="text-sm leading-relaxed text-[#4b524f]">
                  {t.rich('legal', {
                    offer: legalLink('/legal/terms'),
                    privacy: legalLink('/legal/privacy'),
                    parental: legalLink('/legal/parental-consent'),
                  })}
                </span>
              </label>
              <FieldError id="legal-error">{fieldErrors.legal}</FieldError>
            </div>

            <button type="submit" disabled={isAnyLoading} className={PRIMARY_BUTTON}>
              {loading ? t('creating') : t('createAccount')}
            </button>
          </form>

          <OrDivider label={t('orContinueWith')} />
          <GoogleButton
            label={t('googleSignUp')}
            loading={googleLoading}
            disabled={isAnyLoading}
            onClick={handleGoogleSignIn}
          />
        </div>
      )}
    </AuthShell>
  )
}

export default function RegisterPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#f4f3ef]">
          <div className="h-10 w-10 animate-spin rounded-full border-2 border-[#d9d9d3] border-t-[#35695b]" />
        </div>
      }
    >
      <RegisterForm />
    </Suspense>
  )
}
