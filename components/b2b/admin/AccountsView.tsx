'use client'

import { useState, type FormEvent } from 'react'
import { Ban, Loader2, Search, ShieldCheck, Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Field, Textarea } from '@/components/ui/Field'
import { inputClass } from '@/components/ui/styles'
import { Modal, ModalBody, ModalFooter, ModalHeader } from '@/components/ui/Modal'
import { card } from '@/components/b2b/admin/MetricsCharts'

/** Mirrors backend/src/domains/platformAccounts/accounts.ts. */
export interface AccountSummary {
  uid: string
  email: string | null
  phone: string | null
  name: string | null
  provider: string
  createdAt: string | null
  lastActiveAt: string | null
  blocked: boolean
  admin: boolean
  ownedOrgs: number
}
export interface BlockedAccount extends AccountSummary {
  reason: string | null
  blockedAt: string | null
  blockedBy: string | null
}

const PROVIDER: Record<string, string> = {
  password: 'email и пароль',
  google: 'Google',
  apple: 'Apple',
  phone: 'телефон',
  other: 'другое',
}

const day = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleDateString('ru-RU', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : '—'

function Who({ a }: { a: AccountSummary }) {
  return (
    <div className="min-w-0">
      <p className="truncate font-medium text-gray-900">{a.email || a.phone || a.name || a.uid}</p>
      <p className="mt-0.5 text-xs text-gray-400">
        {[
          a.name && a.name !== a.email ? a.name : null,
          a.email && a.phone ? a.phone : null,
          PROVIDER[a.provider] ?? a.provider,
          `с ${day(a.createdAt)}`,
          `последний вход ${day(a.lastActiveAt)}`,
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
      {(a.admin || a.ownedOrgs > 0) && (
        <p className="mt-1 flex flex-wrap gap-1.5">
          {a.admin && (
            <span className="inline-flex items-center gap-1 rounded-full bg-primary-50 px-2 py-0.5 text-xs font-medium text-primary-800">
              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
              админ платформы
            </span>
          )}
          {a.ownedOrgs > 0 && (
            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800">
              владелец организаций: {a.ownedOrgs}
            </span>
          )}
        </p>
      )}
    </div>
  )
}

/** Asks why before blocking: the reason goes into the log next to the admin's name. */
function BlockModal({
  account,
  saving,
  error,
  onConfirm,
  onCancel,
}: {
  account: AccountSummary
  saving: boolean
  error: string | null
  onConfirm: (reason: string) => void
  onCancel: () => void
}) {
  const [reason, setReason] = useState('')
  const [tooShort, setTooShort] = useState(false)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (reason.trim().length < 3) return setTooShort(true)
    onConfirm(reason.trim())
  }
  return (
    <Modal size="sm" labelledBy="block-title" onClose={saving ? undefined : onCancel}>
      <form onSubmit={submit} className="contents">
        <ModalHeader
          title="Заблокировать аккаунт?"
          titleId="block-title"
          subtitle={account.email || account.phone || account.uid}
          icon={Ban}
          tone="rose"
        />
        <ModalBody>
          <div className="space-y-4 text-sm text-gray-600">
            <p>
              Человек не сможет войти, открытая сессия закончится в течение часа. Аккаунт уйдёт из
              метрик. Ничего не удаляется — разблокировать можно в любой момент.
            </p>
            {account.ownedOrgs > 0 && (
              <p className="rounded-xl bg-amber-50 p-3 text-amber-900">
                Это владелец организаций ({account.ownedOrgs}). Сотрудники и родители этих
                организаций продолжат работать, но сам владелец войти не сможет.
              </p>
            )}
            <Field
              label="Причина"
              htmlFor="block-reason"
              required
              hint="Видна только админам платформы, например «фейковая регистрация»"
              error={tooShort ? 'Напишите причину, хотя бы 3 символа' : error}
            >
              <Textarea
                id="block-reason"
                rows={2}
                maxLength={300}
                value={reason}
                autoFocus
                onChange={(e) => {
                  setReason(e.target.value)
                  setTooShort(false)
                }}
              />
            </Field>
          </div>
        </ModalBody>
        <ModalFooter>
          <Button variant="secondary" block onClick={onCancel} disabled={saving}>
            Отмена
          </Button>
          <Button type="submit" variant="danger" block loading={saving}>
            Заблокировать
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}

interface Props {
  myUid: string | undefined
  blocked: BlockedAccount[] | null
  loadError: string | null
  onRetry: () => void
  onSearch: (q: string) => Promise<{ accounts: AccountSummary[]; more: boolean }>
  onBlock: (uid: string, reason: string) => Promise<void>
  onUnblock: (uid: string) => Promise<void>
}

/**
 * Find an account and block it — for spam, fake sign-ups and the team's own leftovers.
 * Blocking turns sign-in off and takes the account out of the metrics; nothing is deleted.
 */
export function AccountsView({
  myUid,
  blocked,
  loadError,
  onRetry,
  onSearch,
  onBlock,
  onUnblock,
}: Props) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<{ accounts: AccountSummary[]; more: boolean } | null>(null)
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState<string | null>(null)
  const [toBlock, setToBlock] = useState<AccountSummary | null>(null)
  const [saving, setSaving] = useState<string | null>(null) // uid being changed
  const [actionError, setActionError] = useState<string | null>(null)

  const search = async (e: FormEvent) => {
    e.preventDefault()
    if (query.trim().length < 3) return setSearchError('Введите хотя бы 3 символа')
    setSearching(true)
    setSearchError(null)
    try {
      setResults(await onSearch(query.trim()))
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Не удалось найти')
    } finally {
      setSearching(false)
    }
  }
  const mark = (uid: string, isBlocked: boolean) =>
    setResults((r) =>
      r
        ? {
            ...r,
            accounts: r.accounts.map((a) => (a.uid === uid ? { ...a, blocked: isBlocked } : a)),
          }
        : r
    )
  const block = async (reason: string) => {
    if (!toBlock) return
    setSaving(toBlock.uid)
    setActionError(null)
    try {
      await onBlock(toBlock.uid, reason)
      mark(toBlock.uid, true)
      setToBlock(null)
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Не удалось заблокировать')
    } finally {
      setSaving(null)
    }
  }
  const unblock = async (uid: string) => {
    setSaving(uid)
    setActionError(null)
    try {
      await onUnblock(uid)
      mark(uid, false)
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Не удалось разблокировать')
    } finally {
      setSaving(null)
    }
  }
  const unblockButton = (uid: string) => (
    <Button
      variant="secondary"
      onClick={() => void unblock(uid)}
      loading={saving === uid}
      disabled={saving !== null}
    >
      <Undo2 className="h-4 w-4" aria-hidden="true" />
      Разблокировать
    </Button>
  )

  return (
    <div className="w-full space-y-6 p-4 sm:p-6 lg:p-8">
      <header>
        <h1 className="text-2xl font-bold text-gray-900">Аккаунты</h1>
        <p className="mt-0.5 max-w-2xl text-sm text-gray-500">
          Блокировка — для спама, фейковых регистраций и лишних аккаунтов команды. Заблокированный
          не может войти и не считается в метриках. Ничего не удаляется: разблокировка возвращает
          всё как было.
        </p>
      </header>

      <section className={card}>
        <form onSubmit={search} className="flex gap-2">
          <label htmlFor="account-search" className="sr-only">
            Email, телефон, имя или uid
          </label>
          <input
            id="account-search"
            type="search"
            value={query}
            autoComplete="off"
            onChange={(e) => {
              setQuery(e.target.value)
              setSearchError(null)
            }}
            placeholder="Email, телефон, имя или uid"
            className={`${inputClass} min-w-0 flex-1`}
          />
          <Button type="submit" loading={searching}>
            {!searching && <Search className="h-4 w-4" aria-hidden="true" />}
            Найти
          </Button>
        </form>
        {searchError && (
          <p role="alert" className="mt-2 text-sm text-red-700">
            {searchError}
          </p>
        )}
        {results && (
          <ul className="mt-4 divide-y divide-gray-100">
            {results.accounts.map((a) => (
              <li
                key={a.uid}
                className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <Who a={a} />
                <div className="shrink-0">
                  {a.blocked ? (
                    <div className="flex items-center gap-3">
                      <span className="text-xs font-semibold text-rose-700">Заблокирован</span>
                      {unblockButton(a.uid)}
                    </div>
                  ) : a.admin || a.uid === myUid ? (
                    <span className="text-xs text-gray-400">
                      {a.uid === myUid ? 'это вы' : 'сначала снимите права админа'}
                    </span>
                  ) : (
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setActionError(null)
                        setToBlock(a)
                      }}
                      disabled={saving !== null}
                    >
                      <Ban className="h-4 w-4" aria-hidden="true" />
                      Заблокировать
                    </Button>
                  )}
                </div>
              </li>
            ))}
            {results.accounts.length === 0 && (
              <li className="py-3 text-sm text-gray-500">Ничего не нашлось</li>
            )}
            {results.more && (
              <li className="py-3 text-xs text-gray-400">
                Показаны первые 20 — уточните запрос, чтобы найти остальных.
              </li>
            )}
          </ul>
        )}
      </section>

      {actionError && !toBlock && (
        <p role="alert" className="text-sm text-red-700">
          {actionError}
        </p>
      )}

      <section className={card}>
        <h2 className="text-base font-bold text-gray-900">
          Заблокированные{' '}
          {blocked && <span className="font-normal text-gray-400">{blocked.length}</span>}
        </h2>
        {loadError ? (
          <p role="alert" className="mt-3 text-sm text-red-700">
            {loadError}{' '}
            <button type="button" onClick={onRetry} className="font-semibold underline">
              Повторить
            </button>
          </p>
        ) : !blocked ? (
          <Loader2 className="mt-3 h-5 w-5 animate-spin text-gray-400" aria-label="Загрузка" />
        ) : blocked.length === 0 ? (
          <p className="mt-2 text-sm text-gray-500">Пока никого.</p>
        ) : (
          <ul className="mt-3 divide-y divide-gray-100">
            {blocked.map((a) => (
              <li
                key={a.uid}
                className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <Who a={a} />
                  <p className="mt-1 text-xs text-gray-600">
                    {a.blockedAt ? `Заблокирован ${day(a.blockedAt)}` : 'Заблокирован не здесь'}
                    {a.reason && <> · «{a.reason}»</>}
                  </p>
                </div>
                <div className="shrink-0">{unblockButton(a.uid)}</div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {toBlock && (
        <BlockModal
          account={toBlock}
          saving={saving === toBlock.uid}
          error={actionError}
          onConfirm={(reason) => void block(reason)}
          onCancel={() => setToBlock(null)}
        />
      )}
    </div>
  )
}
