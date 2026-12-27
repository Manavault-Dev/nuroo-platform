'use client'

import { Suspense, useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { doc, setDoc } from 'firebase/firestore'
import { useRouter } from '@/i18n/navigation'
import { AuthShell } from '@/components/b2b/auth/AuthShell'
import { ErrorBanner } from '@/components/b2b/auth/parts'
import { AboutStep } from '@/components/b2b/onboarding/AboutStep'
import { HoursStep } from '@/components/b2b/onboarding/HoursStep'
import { CalendarStep } from '@/components/b2b/onboarding/CalendarStep'
import { DoneStep, type Readiness } from '@/components/b2b/onboarding/DoneStep'
import { InviteStep } from '@/components/b2b/onboarding/InviteStep'
import { apiClient } from '@/lib/b2b/api'
import { useAuth } from '@/lib/b2b/AuthContext'
import { getCurrentUser, getIdToken } from '@/lib/b2b/authClient'
import { db } from '@/lib/firebase/config'
import {
  aboutErrors,
  DAYS,
  DEFAULT_DURATION,
  DEFAULT_HOURS,
  hoursError,
  saveAbout,
  specialtyCategories,
  weekSchedule,
  type About,
  type AboutError,
  type Hours,
  type HoursError,
} from '@/lib/b2b/onboarding'
import { saveRegistrationName } from '@/lib/b2b/registrationName'
import { detectCountry } from '@/lib/b2b/countries'
import { readSignupKind, saveSignupKind } from '@/lib/b2b/signupKind'
import { getWorkspacePath, type B2bOrgMembership } from '@/src/config/routes'

const EMPTY_ABOUT: About = {
  kind: 'specialist',
  name: '',
  country: '',
  centreType: 'development_center',
  photo: null,
  specialties: [],
  customSpecialty: '',
  categories: [],
  price: '',
  duration: '',
  publish: true,
}

const STEPS = ['about', 'hours', 'calendar', 'done'] as const
type Step = (typeof STEPS)[number]

async function saveSpecialty(uid: string, specialization: string) {
  if (!db) return
  await setDoc(
    doc(db, 'specialists', uid),
    { specialization, updatedAt: new Date().toISOString() },
    { merge: true }
  )
}

function Onboarding() {
  const t = useTranslations('b2b.onboarding')
  const router = useRouter()
  const searchParams = useSearchParams()
  const { user, refreshProfile, logout } = useAuth()

  const requested = searchParams.get('step') as Step | null
  const orgFromUrl = searchParams.get('orgId')
  const [createdOrg, setCreatedOrg] = useState<string | null>(null)
  const orgId = createdOrg ?? orgFromUrl
  // Every later step needs the organization; without one there is only the first.
  const step: Step = requested && STEPS.includes(requested) && orgId ? requested : 'about'

  const [about, setAbout] = useState<About>(EMPTY_ABOUT)
  const [hours, setHours] = useState<Hours>(DEFAULT_HOURS)
  const [savedHours, setSavedHours] = useState(false)
  const [readiness, setReadiness] = useState<Readiness | null>(null)
  const [joining, setJoining] = useState(false)
  const [aboutProblems, setAboutProblems] = useState<AboutError[]>([])
  const [hoursProblem, setHoursProblem] = useState<HoursError | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  // Whoever chose "specialist" or "centre" at registration is not asked again.
  useEffect(() => {
    const kind = readSignupKind()
    if (kind) setAbout((current) => ({ ...current, kind }))
  }, [])

  // Nobody is asked where they are; it can be corrected later in the organization settings.
  useEffect(() => {
    const country = detectCountry({
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      phone: user?.phoneNumber,
    })
    if (country) setAbout((current) => ({ ...current, country }))
  }, [user?.phoneNumber])

  const accountName = user?.displayName || user?.email || ''
  useEffect(() => {
    const typed = user?.displayName?.trim()
    if (typed) setAbout((current) => (current.name ? current : { ...current, name: typed }))
  }, [user?.displayName])

  const goTo = (next: Step, id: string) => {
    setError('')
    router.replace(`/b2b/onboarding?step=${next}&orgId=${id}`)
  }

  const ensureToken = async () => {
    const token = getCurrentUser() ? await getIdToken() : null
    if (!token) {
      router.push('/b2b/login')
      return false
    }
    apiClient.setToken(token)
    return true
  }

  const refreshToken = async () => {
    apiClient.clearCache()
    const token = await getIdToken(true)
    if (token) apiClient.setToken(token)
  }

  /** Runs one action of a step, showing its failure on the screen. */
  const run = async (action: () => Promise<void>) => {
    setError('')
    setBusy(true)
    try {
      if (await ensureToken()) await action()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t('errorSave'))
    } finally {
      setBusy(false)
    }
  }

  const ensureOrganization = async (): Promise<string> => {
    if (orgId) return orgId
    const specialist = about.kind === 'specialist'
    const name = about.name.trim()
    // Everyone starts on the free trial; the plan is chosen later, in billing.
    const created = await apiClient.createMyOrganization(
      name,
      about.country,
      'nuroo',
      specialist ? specialtyCategories(about.specialties) : about.categories,
      specialist ? 'specialist' : about.centreType
    )
    setCreatedOrg(created.orgId)
    saveSignupKind(about.kind)
    await refreshToken()
    if (specialist) await apiClient.createProfile(name).catch(() => undefined)
    else await saveRegistrationName()
    return created.orgId
  }

  const openCabinet = async (id: string) => {
    await refreshProfile({ force: true })
    router.replace(`/b2b?orgId=${id}`)
  }

  const submitAbout = () => {
    const problems = aboutErrors(about)
    setAboutProblems(problems)
    if (problems.length) return
    void run(async () => {
      const id = await ensureOrganization()
      // Set before saving, so a reload after a failure does not create a second organization.
      router.replace(`/b2b/onboarding?step=about&orgId=${id}`)
      const uid = getCurrentUser()!.uid
      await saveAbout({
        api: apiClient,
        saveSpecialty: (value) => saveSpecialty(uid, value),
        orgId: id,
        uid,
        about,
        serviceName: t('serviceName'),
      })
      goTo(about.kind === 'specialist' ? 'hours' : 'done', id)
    })
  }

  const skipAbout = () => {
    if (!about.name.trim()) return setAboutProblems(['name'])
    void run(async () => openCabinet(await ensureOrganization()))
  }

  const submitHours = () => {
    const problem = hoursError(hours)
    setHoursProblem(problem)
    if (problem || !orgId) return
    void run(async () => {
      const uid = getCurrentUser()!.uid
      const { services } = await apiClient.getOrgServices(orgId)
      const mine = services.find((s) => s.specialistId === uid)
      await apiClient.updateSpecialistAvailability(orgId, uid, {
        schedule: weekSchedule(hours),
        slotDurationMinutes: mine?.durationMinutes ?? Number(about.duration || DEFAULT_DURATION),
        breakBetweenSlotsMinutes: 0,
      })
      setSavedHours(true)
      goTo('calendar', orgId)
    })
  }

  const join = (code: string) =>
    void run(async () => {
      const result = await apiClient.acceptInvite(code)
      await refreshToken()
      await saveRegistrationName()
      await refreshProfile({ force: true })
      const membership: B2bOrgMembership = {
        orgId: result.orgId,
        role: result.role === 'specialist' ? 'specialist' : 'admin',
      }
      router.replace(getWorkspacePath(membership))
    })

  const loadReadiness = useCallback(async (id: string) => {
    const token = await getIdToken()
    if (token) apiClient.setToken(token)
    const [setup, calendar] = await Promise.all([
      apiClient.getBookingSetup(id).catch(() => null),
      apiClient.getCalendarStatus().catch(() => null),
    ])
    setReadiness({
      // Unknown when the check failed: the screen then claims nothing either way.
      isPublic: setup ? setup.marketplace.isPublic : null,
      isBookable: setup?.isBookable ?? false,
      hasSchedule: setup ? setup.schedule.usable > 0 : null,
      calendarConnected: calendar?.connected ?? false,
    })
  }, [])

  useEffect(() => {
    if (step === 'done' && orgId && user) void loadReadiness(orgId)
  }, [step, orgId, user, loadReadiness])

  const specialist = about.kind === 'specialist'
  const done = step === 'done'
  const bookable = done && Boolean(readiness?.isPublic && readiness.isBookable)

  const workingDays = DAYS.filter((d) => hours.days.includes(d))
  const hoursSummary = savedHours
    ? `${workingDays.map((d) => t(`day_${d}`)).join(', ')}, ${hours.start}–${hours.end}`
    : null

  return (
    <AuthShell
      headline={t(done ? (bookable ? 'readyHeadline' : 'createdHeadline') : 'headline')}
      accent={t(done ? (bookable ? 'readyAccent' : 'createdAccent') : 'accent')}
      lead={t(done ? (bookable ? 'readyLead' : 'createdLead') : specialist ? 'lead' : 'centreLead')}
      account={
        <p className="flex min-w-0 items-center gap-3 text-sm">
          <span className="hidden truncate text-[#6b736f] sm:inline">{accountName}</span>
          <button
            type="button"
            onClick={async () => {
              await logout()
              router.push('/b2b/login')
            }}
            className="font-semibold text-[#35695b] hover:underline"
          >
            {t('logout')}
          </button>
        </p>
      }
    >
      <ErrorBanner>{error}</ErrorBanner>

      {step === 'about' && !joining && (
        <AboutStep
          about={about}
          onChange={(patch) => {
            setAbout((current) => ({ ...current, ...patch }))
            setAboutProblems([])
          }}
          errors={aboutProblems}
          busy={busy}
          canChooseKind={!orgId}
          onSubmit={submitAbout}
          onLater={skipAbout}
          onInvite={() => {
            setError('')
            setJoining(true)
          }}
        />
      )}
      {step === 'about' && joining && (
        <InviteStep
          busy={busy}
          onJoin={join}
          onBack={() => {
            setError('')
            setJoining(false)
          }}
        />
      )}
      {step === 'hours' && orgId && (
        <HoursStep
          hours={hours}
          onChange={(patch) => {
            setHours((current) => ({ ...current, ...patch }))
            setHoursProblem(null)
          }}
          error={hoursProblem}
          busy={busy}
          onSubmit={submitHours}
          onBack={() => goTo('about', orgId)}
          onLater={() => goTo('calendar', orgId)}
        />
      )}
      {step === 'calendar' && orgId && (
        <CalendarStep
          orgId={orgId}
          failed={searchParams.get('calendar') === 'error'}
          onDone={() => goTo('done', orgId)}
        />
      )}
      {done && orgId && readiness && (
        <DoneStep
          orgId={orgId}
          specialist={specialist}
          readiness={readiness}
          hoursSummary={hoursSummary}
          busy={busy}
          onOpen={() => void run(() => openCabinet(orgId))}
        />
      )}
    </AuthShell>
  )
}

export default function OnboardingPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#f4f3ef]" />}>
      <Onboarding />
    </Suspense>
  )
}
