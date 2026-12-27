'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter, Link } from '@/i18n/navigation'
import { useAuth } from '@/lib/b2b/AuthContext'
import { getIdToken } from '@/lib/b2b/authClient'
import { usePlatformAdminState } from '@/lib/b2b/usePlatformAdmin'
import { AlertTriangle, CheckCircle2, Loader2, Search } from 'lucide-react'
import { useAlert } from '@/components/ui/AlertDialog'

const API_URL = `${(process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:3101').replace(/\/+$/, '')}/v1`

interface OrgAccessRow {
  orgId: string
  name: string
  status: string | null
  billingStatus: string | null
  plan: string | null
  trialEndsAt: string | null
  currentPeriodEnd: string | null
  earlyAccess: { enabled: boolean; endsAt: string | null; note: string | null }
}

async function adminFetch<T>(path: string, token: string, options?: RequestInit): Promise<T> {
  const r = await fetch(`${API_URL}${path}`, {
    cache: 'no-store',
    ...options,
    headers: {
      ...(options?.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      Authorization: `Bearer ${token}`,
      ...options?.headers,
    },
  })
  if (!r.ok) {
    const body = await r.json().catch(() => ({}))
    throw new Error(body.error || r.statusText)
  }
  return r.json()
}

// The end date is saved as the end of that calendar day (UTC), so show it as
// the same calendar day the admin picked, whatever time zone they are in.
const fmtDay = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('ru-RU', { timeZone: 'UTC' }) : '—'

const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('ru-RU') : '—')

/** What the organization is on today, in plain words. */
function describePlan(org: OrgAccessRow): string {
  const now = Date.now()
  const trialEnd = org.trialEndsAt ? new Date(org.trialEndsAt).getTime() : null
  const periodEnd = org.currentPeriodEnd ? new Date(org.currentPeriodEnd).getTime() : null
  switch (org.billingStatus) {
    case 'active':
    case 'manual_active':
      return `Платная подписка${periodEnd ? ` до ${fmt(org.currentPeriodEnd)}` : ''}`
    case 'trialing':
      return trialEnd && trialEnd < now
        ? `Пробный период закончился ${fmt(org.trialEndsAt)}`
        : `Пробный период до ${fmt(org.trialEndsAt)}`
    case 'past_due':
      return 'Проблема с оплатой'
    case 'suspended':
      return 'Приостановлена'
    case 'expired':
    case 'cancelled':
    case 'canceled':
      return 'Подписка закончилась'
    default:
      return 'Нет подписки'
  }
}

// Platform admins give free (pilot) access to individual organizations here.
// The platform-wide switch lives on the System / App Control page.
export default function OrgAccessAdminPage() {
  const { confirm } = useAlert()
  const { user } = useAuth()
  const router = useRouter()
  const adminState = usePlatformAdminState(user?.uid)
  const isPlatformAdmin = adminState === 'yes'

  const [orgs, setOrgs] = useState<OrgAccessRow[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [onlyFree, setOnlyFree] = useState(false)

  const [editingId, setEditingId] = useState<string | null>(null)
  const [endsAt, setEndsAt] = useState('')
  const [note, setNote] = useState('')
  const [savingId, setSavingId] = useState<string | null>(null)
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)

  useEffect(() => {
    if (user === null || adminState === 'no') router.replace('/b2b')
  }, [user, adminState, router])

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const token = await getIdToken()
      if (!token) throw new Error('No session')
      const res = await adminFetch<{ orgs: OrgAccessRow[] }>('/admin/billing/overview', token)
      setOrgs(res.orgs)
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Не удалось загрузить список')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!isPlatformAdmin) return
    void load()
  }, [isPlatformAdmin, load])

  const save = async (org: OrgAccessRow, enabled: boolean) => {
    setSavingId(org.orgId)
    setMessage(null)
    try {
      const token = await getIdToken()
      if (!token) throw new Error('No session')
      await adminFetch(`/orgs/${org.orgId}/billing/early-access`, token, {
        method: 'PUT',
        body: JSON.stringify({
          enabled,
          endsAt: enabled && endsAt ? endsAt : null,
          note: note.trim() || undefined,
        }),
      })
      setMessage({
        kind: 'ok',
        text: enabled
          ? `«${org.name}»: бесплатный доступ ${endsAt ? `до ${endsAt}` : 'без даты окончания'}`
          : `«${org.name}»: бесплатный доступ отключён`,
      })
      setEditingId(null)
      await load()
    } catch (err) {
      setMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Не удалось сохранить',
      })
    } finally {
      setSavingId(null)
    }
  }

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return orgs.filter(
      (o) => (!q || o.name.toLowerCase().includes(q)) && (!onlyFree || o.earlyAccess.enabled)
    )
  }, [orgs, query, onlyFree])

  if (!isPlatformAdmin) {
    return (
      <div className="flex items-center justify-center min-h-[40vh]">
        <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
      </div>
    )
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-4xl">
      <p className="text-sm text-gray-500 mb-5">
        Бесплатный доступ для пилотов. Данные и права организации не меняются. Чтобы открыть доступ
        всем сразу — включите «Ранний доступ» в{' '}
        <Link href="/b2b/admin/system" className="text-primary-600 hover:underline">
          App Control
        </Link>
        .
      </p>

      {message && (
        <div
          role="status"
          className={`flex items-center gap-2 mb-4 p-3 border rounded-lg text-sm ${
            message.kind === 'ok'
              ? 'bg-green-50 border-green-200 text-green-700'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {message.kind === 'ok' ? (
            <CheckCircle2 className="w-4 h-4" />
          ) : (
            <AlertTriangle className="w-4 h-4" />
          )}
          {message.text}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 mb-4">
        <div className="relative flex-1 min-w-[12rem]">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            id="org-access-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Найти организацию"
            className="w-full border border-gray-200 rounded-lg pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gray-900/10"
          />
        </div>
        <label className="flex items-center gap-2 text-sm text-gray-600">
          <input
            id="org-access-only-free"
            type="checkbox"
            checked={onlyFree}
            onChange={(e) => setOnlyFree(e.target.checked)}
          />
          Только с бесплатным доступом
        </label>
      </div>

      {loading && (
        <div className="flex justify-center py-10">
          <Loader2 className="w-5 h-5 animate-spin text-gray-400" />
        </div>
      )}

      {loadError && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
          {loadError}
          {/platform admin/i.test(loadError) && (
            <span className="block mt-1 text-red-600">
              Нужны права platform_admin в аккаунте: выполните scripts/grantPlatformAdmin.ts и
              войдите заново.
            </span>
          )}
        </div>
      )}

      {!loading && !loadError && (
        <ul className="divide-y divide-gray-100 bg-white border border-gray-200 rounded-2xl">
          {visible.length === 0 && <li className="p-5 text-sm text-gray-500">Ничего не найдено</li>}
          {visible.map((org) => {
            const editing = editingId === org.orgId
            const saving = savingId === org.orgId
            return (
              <li key={org.orgId} className="p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium text-gray-900 truncate">{org.name}</p>
                    <p className="text-sm text-gray-500">{describePlan(org)}</p>
                    {org.earlyAccess.enabled && (
                      <p className="text-sm text-green-700 mt-1">
                        Бесплатный доступ{' '}
                        {org.earlyAccess.endsAt
                          ? `до ${fmtDay(org.earlyAccess.endsAt)}`
                          : 'без даты окончания'}
                        {org.earlyAccess.note ? ` · ${org.earlyAccess.note}` : ''}
                      </p>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(editing ? null : org.orgId)
                        setEndsAt(org.earlyAccess.endsAt?.slice(0, 10) ?? '')
                        setNote(org.earlyAccess.note ?? '')
                        setMessage(null)
                      }}
                      className="px-3 py-1.5 text-sm rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-50"
                    >
                      {org.earlyAccess.enabled ? 'Изменить' : 'Выдать доступ'}
                    </button>
                    {org.earlyAccess.enabled && (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={async () => {
                          const ok = await confirm(
                            `Отключить бесплатный доступ для «${org.name}»?`,
                            {
                              title: 'Отключить доступ',
                              confirmLabel: 'Отключить',
                              cancelLabel: 'Отмена',
                            }
                          )
                          if (ok) {
                            setEndsAt('')
                            void save(org, false)
                          }
                        }}
                        className="px-3 py-1.5 text-sm rounded-lg border border-red-200 text-red-600 hover:bg-red-50 disabled:opacity-50"
                      >
                        Отключить
                      </button>
                    )}
                  </div>
                </div>

                {editing && (
                  <div className="mt-3 grid gap-3 sm:grid-cols-[auto_1fr_auto] sm:items-end">
                    <div>
                      <label
                        htmlFor={`access-ends-${org.orgId}`}
                        className="block text-xs font-medium text-gray-600 mb-1"
                      >
                        Действует до (необязательно)
                      </label>
                      <input
                        id={`access-ends-${org.orgId}`}
                        type="date"
                        value={endsAt}
                        onChange={(e) => setEndsAt(e.target.value)}
                        className="border border-gray-200 rounded-lg px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`access-note-${org.orgId}`}
                        className="block text-xs font-medium text-gray-600 mb-1"
                      >
                        Заметка
                      </label>
                      <input
                        id={`access-note-${org.orgId}`}
                        type="text"
                        maxLength={500}
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                        placeholder="Например: пилот, договорённость с директором"
                        className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void save(org, true)}
                      className="px-4 py-2 text-sm font-medium rounded-lg bg-gray-900 text-white hover:bg-gray-800 disabled:opacity-50"
                    >
                      {saving ? 'Сохранение…' : 'Сохранить'}
                    </button>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
