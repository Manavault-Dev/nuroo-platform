'use client'

import { useMemo, useState, type ReactNode } from 'react'
import { Search } from 'lucide-react'
import { inputClass } from '@/components/ui/styles'
import { card } from '@/components/b2b/admin/MetricsCharts'
import type { OrgRow, PersonRow } from '@/components/b2b/admin/peopleTypes'
import {
  NO_ORG_FILTER,
  NO_PEOPLE_FILTER,
  PLATFORM_LABEL,
  ROLE_LABEL,
  STAGE_LABEL,
  countryChoices,
  countryName,
  filterOrgs,
  filterPeople,
  type OrgFilters,
  type PeopleFilters,
} from '@/lib/b2b/adminPeople'

const PAGE = 100
const day = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' })
    : '—'
const TEST_NOTE = 'Тестовый: не входит в цифры'

const th = 'whitespace-nowrap px-3 py-2 text-left text-xs font-semibold uppercase text-gray-400'
const td = 'px-3 py-2.5 align-top text-sm text-gray-700'

function Select<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string
  value: T
  onChange: (v: T) => void
  options: { value: T; label: string }[]
}) {
  return (
    <label className="flex flex-col gap-1 text-xs font-medium text-gray-500">
      {label}
      <select
        className={`${inputClass} py-2 text-sm`}
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  )
}

function Check({
  label,
  checked,
  onChange,
}: {
  label: string
  checked: boolean
  onChange: (v: boolean) => void
}) {
  return (
    <label className="flex items-center gap-2 pb-2 text-sm text-gray-600">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  )
}

function SearchBox({
  value,
  onChange,
  placeholder,
}: {
  value: string
  onChange: (v: string) => void
  placeholder: string
}) {
  return (
    <div className="relative min-w-[14rem] flex-1">
      <Search
        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
        aria-hidden="true"
      />
      <input
        className={`${inputClass} w-full pl-9`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
      />
    </div>
  )
}

function Table({
  head,
  children,
  shown,
  total,
  onMore,
}: {
  head: string[]
  children: ReactNode
  shown: number
  total: number
  onMore: () => void
}) {
  return (
    <div className={`${card} !p-0`}>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[56rem] divide-y divide-gray-100">
          <thead>
            <tr>
              {head.map((h) => (
                <th key={h} className={th}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">{children}</tbody>
        </table>
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-gray-100 px-4 py-3 text-sm text-gray-500">
        <span>
          Показано {Math.min(shown, total).toLocaleString('ru-RU')} из{' '}
          {total.toLocaleString('ru-RU')}
        </span>
        {shown < total && (
          <button type="button" onClick={onMore} className="font-medium text-primary-700">
            Показать ещё {PAGE}
          </button>
        )}
      </div>
    </div>
  )
}

function TestBadge({ note = TEST_NOTE }: { note?: string }) {
  return (
    <span
      title={note}
      className="ml-1.5 rounded-full bg-gray-100 px-1.5 py-0.5 text-[10px] font-medium text-gray-500"
    >
      тест
    </span>
  )
}

export function PeopleTable({ rows }: { rows: PersonRow[] }) {
  const [f, setF] = useState<PeopleFilters>(NO_PEOPLE_FILTER)
  const [shown, setShown] = useState(PAGE)
  const set = (patch: Partial<PeopleFilters>) => {
    setF((prev) => ({ ...prev, ...patch }))
    setShown(PAGE)
  }
  const countries = useMemo(
    () => countryChoices(rows.filter((p) => f.showTest || !p.test).map((p) => p.country)),
    [rows, f.showTest]
  )
  const found = useMemo(() => filterPeople(rows, f), [rows, f])

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <SearchBox
          value={f.query}
          onChange={(query) => set({ query })}
          placeholder="Почта или название центра"
        />
        <Select
          label="Кто"
          value={f.role}
          onChange={(role) => set({ role })}
          options={[
            { value: 'all', label: 'Все' },
            { value: 'parent', label: 'Родители' },
            { value: 'staff', label: 'Сотрудники' },
            { value: 'admin', label: 'Админы платформы' },
          ]}
        />
        <Select
          label="Страна"
          value={f.country}
          onChange={(country) => set({ country })}
          options={[
            { value: 'all', label: 'Все страны' },
            ...countries.map((c) => ({
              value: c.code,
              label: `${countryName(c.code)} · ${c.count}`,
            })),
          ]}
        />
        <Select
          label="Устройство"
          value={f.platform}
          onChange={(platform) => set({ platform })}
          options={[
            { value: 'all', label: 'Все' },
            { value: 'ios', label: PLATFORM_LABEL.ios },
            { value: 'android', label: PLATFORM_LABEL.android },
            { value: 'web', label: PLATFORM_LABEL.web },
            { value: 'unknown', label: PLATFORM_LABEL.unknown },
          ]}
        />
        <Check
          label="Заходили за 30 дней"
          checked={f.activeOnly}
          onChange={(activeOnly) => set({ activeOnly })}
        />
        <Check
          label="Показать тестовых"
          checked={f.showTest}
          onChange={(showTest) => set({ showTest })}
        />
      </div>
      <Table
        head={['Аккаунт', 'Кто', 'Центры', 'Страна', 'Устройство', 'С нами с', 'Последний вход']}
        shown={shown}
        total={found.length}
        onMore={() => setShown((n) => n + PAGE)}
      >
        {found.slice(0, shown).map((p) => (
          <tr key={p.uid} className={p.test ? 'bg-gray-50/60 text-gray-500' : ''}>
            <td className={td}>
              <span className="font-medium text-gray-900">{p.email || p.uid}</span>
              {p.test && <TestBadge />}
              {p.blocked && (
                <span className="ml-1.5 rounded-full bg-red-50 px-1.5 py-0.5 text-[10px] font-medium text-red-700">
                  заблокирован
                </span>
              )}
              <p className="mt-0.5 text-xs text-gray-400">
                {p.hasChild ? 'есть ребёнок' : 'без ребёнка'}
                {p.useful30 ? ' · делал полезное' : ''}
              </p>
            </td>
            <td className={td}>{ROLE_LABEL[p.role]}</td>
            <td className={td}>{p.orgs.map((o) => o.name).join(', ') || '—'}</td>
            <td className={td}>
              {p.country ? (
                countryName(p.country)
              ) : (
                <span className="text-gray-400">ещё не видели</span>
              )}
              {p.countries.length > 1 && (
                <p className="text-xs text-gray-400">
                  были: {p.countries.map(countryName).join(', ')}
                </p>
              )}
            </td>
            <td className={td}>
              {p.platforms.length > 0 ? p.platforms.map((x) => PLATFORM_LABEL[x]).join(', ') : '—'}
            </td>
            <td className={td}>{day(p.createdAt)}</td>
            <td className={td}>{day(p.lastActiveAt)}</td>
          </tr>
        ))}
      </Table>
    </div>
  )
}

export function OrgsTable({ rows }: { rows: OrgRow[] }) {
  const [f, setF] = useState<OrgFilters>(NO_ORG_FILTER)
  const [shown, setShown] = useState(PAGE)
  const set = (patch: Partial<OrgFilters>) => {
    setF((prev) => ({ ...prev, ...patch }))
    setShown(PAGE)
  }
  const countries = useMemo(() => {
    const seen = new Map<string, { code: string; count: number }>()
    for (const o of rows) {
      if (!f.showTest && o.test) continue
      const text = (o.country ?? '').trim()
      const key = text.toLowerCase() || 'unknown'
      const row = seen.get(key) ?? { code: text || 'unknown', count: 0 }
      row.count++
      seen.set(key, row)
    }
    return [...seen.values()].sort(
      (a, b) => Number(a.code === 'unknown') - Number(b.code === 'unknown') || b.count - a.count
    )
  }, [rows, f.showTest])
  const found = useMemo(() => filterOrgs(rows, f), [rows, f])

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <SearchBox
          value={f.query}
          onChange={(query) => set({ query })}
          placeholder="Название, город или почта владельца"
        />
        <Select
          label="Этап"
          value={f.stage}
          onChange={(stage) => set({ stage })}
          options={[
            { value: 'all', label: 'Все' },
            ...(Object.keys(STAGE_LABEL) as (keyof typeof STAGE_LABEL)[]).map((s) => ({
              value: s,
              label: STAGE_LABEL[s],
            })),
          ]}
        />
        <Select
          label="Страна центра"
          value={f.country}
          onChange={(country) => set({ country })}
          options={[
            { value: 'all', label: 'Все страны' },
            ...countries.map((c) => ({
              value: c.code,
              label: `${c.code === 'unknown' ? 'Не указана' : c.code} · ${c.count}`,
            })),
          ]}
        />
        <Select
          label="Оплата"
          value={f.payment}
          onChange={(payment) => set({ payment })}
          options={[
            { value: 'all', label: 'Все' },
            { value: 'paid', label: 'Платные' },
            { value: 'free', label: 'Бесплатные' },
          ]}
        />
        <Check
          label="Показать тестовые"
          checked={f.showTest}
          onChange={(showTest) => set({ showTest })}
        />
      </div>
      <Table
        head={[
          'Организация',
          'Где',
          'Этап',
          'Тариф',
          'Сотрудн.',
          'Родит.',
          'Детей',
          'Создана',
          'Активность',
        ]}
        shown={shown}
        total={found.length}
        onMore={() => setShown((n) => n + PAGE)}
      >
        {found.slice(0, shown).map((o) => (
          <tr key={o.id} className={o.test ? 'bg-gray-50/60 text-gray-500' : ''}>
            <td className={td}>
              <span className="font-medium text-gray-900">{o.name}</span>
              {o.test && <TestBadge />}
              <p className="mt-0.5 text-xs text-gray-400">{o.ownerEmail ?? 'владельца нет'}</p>
            </td>
            <td className={td}>{[o.country, o.city].filter(Boolean).join(', ') || '—'}</td>
            <td className={td}>{STAGE_LABEL[o.stage]}</td>
            <td className={td}>
              {o.paid ? (
                <span className="font-medium text-emerald-700">платная</span>
              ) : (
                <span className="text-gray-400">бесплатная</span>
              )}
              {o.planId && <p className="text-xs text-gray-400">{o.planId}</p>}
            </td>
            <td className={td}>{o.members}</td>
            <td className={td}>{o.parents}</td>
            <td className={td}>{o.children}</td>
            <td className={td}>{day(o.createdAt)}</td>
            <td className={td}>{day(o.lastActiveAt)}</td>
          </tr>
        ))}
      </Table>
    </div>
  )
}
