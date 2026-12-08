'use client'

import { useState, type FormEvent } from 'react'
import { X } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { inputClass, selectClass } from '@/components/ui/styles'
import { card } from '@/components/b2b/admin/MetricsCharts'
import type {
  MetricsReport,
  OrgOption,
  TestConfig,
  TestReason,
} from '@/components/b2b/admin/metricsTypes'

const count = (n: number) => n.toLocaleString('ru-RU')

interface Stage {
  label: string
  meaning: string
  value: number
  /** A step of the chain: its bar is measured against the first step, with the share kept. */
  step?: boolean
}

/**
 * One funnel: the chain of steps, each a part of the one before (bar and share of the step
 * before), then the figures that stand apart from the chain.
 */
function Funnel({ title, hint, stages }: { title: string; hint: string; stages: Stage[] }) {
  const steps = stages.filter((s) => s.step)
  const top = Math.max(1, steps[0]?.value ?? 1)
  return (
    <section className={card}>
      <h2 className="text-base font-bold text-gray-900">{title}</h2>
      <p className="mt-0.5 text-xs text-gray-500">{hint}</p>
      <ol className="mt-4 space-y-3">
        {stages.map((s) => {
          const before = s.step ? steps[steps.indexOf(s) - 1] : undefined
          const share =
            before && before.value > 0 ? Math.round((s.value / before.value) * 100) : null
          return (
            <li key={s.label} className="space-y-1">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-sm font-medium text-gray-800">{s.label}</span>
                <span className="shrink-0 text-right tabular-nums">
                  <span className="text-base font-bold text-gray-900">{count(s.value)}</span>
                  {share !== null && (
                    <span className="ml-1.5 text-xs text-gray-400">{share}% от прошлого</span>
                  )}
                </span>
              </div>
              {s.step && (
                <span className="block h-2 overflow-hidden rounded-full bg-gray-100">
                  <span
                    className="block h-full rounded-full bg-primary-500"
                    style={{ width: `${Math.min(100, (s.value / top) * 100)}%` }}
                  />
                </span>
              )}
              <p className="text-xs leading-snug text-gray-400">{s.meaning}</p>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

const REASON: Record<TestReason, string> = {
  admin: 'админ платформы',
  blocked: 'заблокирован',
  domain: 'адрес команды или одноразовый',
  demo: 'демо-данные',
  marked: 'отмечен вручную',
  name: '«тест» или «демо» в названии',
  team_only: 'в ней только аккаунты команды',
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * Accounts and organizations left out of the numbers, found by rules or marked by hand. What
 * was marked by hand can be unmarked; a change saves at once and the numbers are read again.
 */
function TestAccounts({
  metrics: m,
  orgs,
  onSave,
}: {
  metrics: MetricsReport
  orgs: OrgOption[]
  onSave: (config: TestConfig) => Promise<void>
}) {
  const { testAccounts, testOrgs } = m.segments
  const config = m.testConfig
  const [orgId, setOrgId] = useState('')
  const [email, setEmail] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const save = async (next: TestConfig) => {
    setSaving(true)
    setError(null)
    try {
      await onSave(next)
      return true
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сохранить')
      return false
    } finally {
      setSaving(false)
    }
  }
  const markOrg = async (e: FormEvent) => {
    e.preventDefault()
    if (!orgId || config.orgIds.includes(orgId)) return
    if (await save({ ...config, orgIds: [...config.orgIds, orgId] })) setOrgId('')
  }
  const markEmail = async (e: FormEvent) => {
    e.preventDefault()
    const value = email.trim().toLowerCase()
    if (!EMAIL_RE.test(value)) {
      setError('Введите email целиком, например qa@gmail.com')
      return
    }
    if (config.emails.includes(value)) return setEmail('')
    if (await save({ ...config, emails: [...config.emails, value] })) setEmail('')
  }
  const testOrgIds = new Set(testOrgs.map((o) => o.id))
  const choosable = orgs.filter((o) => !testOrgIds.has(o.id))
  // Emails marked by hand that are no account yet still show, so they can be unmarked.
  const unknownEmails = config.emails.filter((e) => !testAccounts.some((a) => a.email === e))

  const unmark = (label: string, onClick: () => void) => (
    <button
      type="button"
      onClick={onClick}
      disabled={saving}
      aria-label={`Вернуть в цифры: ${label}`}
      className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700 disabled:opacity-50"
    >
      <X className="h-4 w-4" aria-hidden="true" />
    </button>
  )

  return (
    <section className={card}>
      <h2 className="text-base font-bold text-gray-900">Тестовые — не в цифрах</h2>
      <p className="mt-0.5 text-xs text-gray-500">
        Админы, адреса команды (usenuroo.com, nuroo.app), одноразовые почты, демо-данные,
        заблокированные и всё, что отмечено вручную. Организация тестовая, если отмечена, в названии
        «тест» или «демо», или в ней только тестовые аккаунты.
      </p>

      <div className="mt-4 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="min-w-0 space-y-3">
          <h3 className="text-sm font-semibold text-gray-800">
            Организации <span className="font-normal text-gray-400">{testOrgs.length}</span>
          </h3>
          <form onSubmit={markOrg} className="flex gap-2">
            <label htmlFor="test-org" className="sr-only">
              Организация
            </label>
            <select
              id="test-org"
              value={orgId}
              onChange={(e) => {
                setOrgId(e.target.value)
                setError(null)
              }}
              className={`${selectClass} min-w-0 flex-1`}
            >
              <option value="">Выберите организацию…</option>
              {choosable.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
            <Button type="submit" variant="secondary" disabled={!orgId} loading={saving}>
              Отметить
            </Button>
          </form>
          <ul className="divide-y divide-gray-50 text-sm">
            {testOrgs.map((o) => (
              <li key={o.id} className="flex items-center justify-between gap-2 py-2">
                <span className="min-w-0">
                  <span className="block truncate text-gray-800">{o.name}</span>
                  <span className="text-xs text-gray-400">{REASON[o.reason]}</span>
                </span>
                {o.reason === 'marked' &&
                  unmark(
                    o.name,
                    () =>
                      void save({ ...config, orgIds: config.orgIds.filter((id) => id !== o.id) })
                  )}
              </li>
            ))}
            {testOrgs.length === 0 && <li className="py-2 text-gray-400">Нет</li>}
          </ul>
        </div>

        <div className="min-w-0 space-y-3">
          <h3 className="text-sm font-semibold text-gray-800">
            Аккаунты <span className="font-normal text-gray-400">{testAccounts.length}</span>
          </h3>
          <form onSubmit={markEmail} className="flex gap-2">
            <label htmlFor="test-email" className="sr-only">
              Email аккаунта
            </label>
            <input
              id="test-email"
              type="email"
              inputMode="email"
              autoComplete="off"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value)
                setError(null)
              }}
              placeholder="email аккаунта"
              className={`${inputClass} min-w-0 flex-1`}
            />
            <Button type="submit" variant="secondary" disabled={!email.trim()} loading={saving}>
              Отметить
            </Button>
          </form>
          <ul className="max-h-72 divide-y divide-gray-50 overflow-y-auto text-sm">
            {testAccounts.map((a) => (
              <li key={a.uid} className="flex items-center justify-between gap-2 py-2">
                <span className="min-w-0">
                  <span className="block truncate text-gray-800">{a.email || a.uid}</span>
                  <span className="text-xs text-gray-400">{REASON[a.reason]}</span>
                </span>
                {a.reason === 'marked' &&
                  unmark(
                    a.email,
                    () =>
                      void save({ ...config, emails: config.emails.filter((e) => e !== a.email) })
                  )}
              </li>
            ))}
            {unknownEmails.map((e) => (
              <li key={e} className="flex items-center justify-between gap-2 py-2">
                <span className="min-w-0">
                  <span className="block truncate text-gray-800">{e}</span>
                  <span className="text-xs text-gray-400">отмечен вручную, аккаунта пока нет</span>
                </span>
                {unmark(
                  e,
                  () => void save({ ...config, emails: config.emails.filter((x) => x !== e) })
                )}
              </li>
            ))}
            {testAccounts.length + unknownEmails.length === 0 && (
              <li className="py-2 text-gray-400">Нет</li>
            )}
          </ul>
        </div>
      </div>
      {error && (
        <p role="alert" className="mt-3 text-sm text-red-700">
          {error}
        </p>
      )}
    </section>
  )
}

/** Who is who: the funnels of organizations and parents, and what is left out as test. */
export function MetricsSegments({
  metrics: m,
  orgs,
  onSaveTests,
}: {
  metrics: MetricsReport
  orgs: OrgOption[]
  onSaveTests: (config: TestConfig) => Promise<void>
}) {
  const o = m.segments.orgs
  const p = m.segments.parents
  return (
    <section className="space-y-3">
      <h2 className="text-sm font-bold uppercase tracking-wide text-gray-500">Кто есть кто</h2>
      <p className="-mt-2 text-xs text-gray-400">
        На сегодня, без тестовых. Каждый следующий этап — часть предыдущего.
      </p>
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
        <Funnel
          title="Организации"
          hint="От карточки в каталоге до центра, где работают реальные семьи"
          stages={[
            {
              label: 'Импортированные публичные карточки',
              meaning: 'Карточка в каталоге, владелец ещё не заявился',
              value: o.imported,
            },
            {
              label: 'Ждут подтверждения',
              meaning: 'Владелец заявился, заявка на проверке',
              value: o.awaitingClaim,
            },
            {
              label: 'Подтверждённые',
              meaning: 'Есть владелец: зарегистрировался сам или заявку одобрили',
              value: o.confirmed,
              step: true,
            },
            {
              label: 'Начали onboarding',
              meaning: 'Добавили реального ребёнка, пригласили семью или коллегу',
              value: o.onboarding,
              step: true,
            },
            {
              label: 'Активированные',
              meaning: 'Хотя бы один реальный родитель привязан к ребёнку в центре',
              value: o.activated,
              step: true,
            },
            {
              label: 'Платные',
              meaning: 'Подписка оплачена и не истекла',
              value: o.paid,
            },
          ]}
        />
        <Funnel
          title="Родители"
          hint="От аккаунта до семьи, которая работает с реальным центром"
          stages={[
            {
              label: 'Все родители',
              meaning: 'Аккаунты, которые не сотрудники организаций',
              value: p.total,
              step: true,
            },
            {
              label: 'С ребёнком',
              meaning: 'Заполнили профиль ребёнка или их привязал центр',
              value: p.withChild,
              step: true,
            },
            {
              label: 'Подключены к реальному центру',
              meaning: 'Привязаны к ребёнку в активированной организации',
              value: p.connected,
              step: true,
            },
            {
              label: 'Без ребёнка',
              meaning: 'Зарегистрировались, но ребёнка нет ни у себя, ни в центре',
              value: p.withoutChild,
            },
          ]}
        />
      </div>
      <TestAccounts metrics={m} orgs={orgs} onSave={onSaveTests} />
    </section>
  )
}
