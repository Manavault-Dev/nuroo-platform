'use client'

import { useEffect, useState } from 'react'
import { useRouter } from '@/i18n/navigation'
import { useLocale, useTranslations } from 'next-intl'
import { usePageAuth } from '@/lib/b2b/usePageAuth'
import { usePlanGate } from '@/lib/b2b/planGate'
import { useOpenFromQuery } from '@/lib/b2b/useOpenFromQuery'
import { apiClient, type ChildSummary } from '@/lib/b2b/api'
import { formatMoney } from '@/lib/b2b/expenseForm'
import {
  Users,
  ChevronRight,
  CheckCircle2,
  Clock,
  Search,
  Archive,
  Loader2,
  Pencil,
  Check,
  X,
  UserPlus,
  Upload,
  Wallet,
} from 'lucide-react'
import { useAlert } from '@/components/ui/AlertDialog'
import { AddChildModal } from '@/components/b2b/AddChildModal'
import { PaymentFilterChips } from '@/components/b2b/children/PaymentFilterChips'
import { ChildrenFilterBar } from '@/components/b2b/children/ChildrenFilterBar'
import {
  EMPTY_FILTER,
  filterChildren,
  groupChoices,
  isFiltered,
  loadFilter,
  saveFilter,
  withoutJoinDate,
  type ChildFilter,
} from '@/lib/b2b/childrenFilter'
import { PaymentPill } from '@/components/b2b/children/PaymentPill'
import { useChildPayments } from '@/components/b2b/children/useChildPayments'
import { ChildrenImportModal } from '@/components/b2b/ChildrenImportModal'
import { ArchiveChildModal, archivedMessage } from '@/components/b2b/children/ArchiveChildModal'
import { ArchivedChildrenList } from '@/components/b2b/children/ArchivedChildrenList'
import {
  EmptyState,
  GradientAvatar,
  StatCard,
  primaryButtonClass,
  secondaryButtonClass,
} from '@/components/ui/soft'

// ── Helpers ───────────────────────────────────────────────────────────────────

function getInitials(name: string) {
  return name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)
}

function daysSince(dateStr?: string): number | null {
  if (!dateStr) return null
  return Math.floor((Date.now() - new Date(dateStr).getTime()) / 86400000)
}

type Status = 'active' | 'inactive' | 'new'
function getStatus(child: ChildSummary): Status {
  const d = daysSince(child.lastActiveDate)
  if (d === null) return 'new'
  if (d <= 7) return 'active'
  return 'inactive'
}

function StatusPill({ status, label }: { status: Status; label: string }) {
  const map = {
    active: 'bg-emerald-100 text-emerald-700',
    inactive: 'bg-amber-100 text-amber-700',
    new: 'bg-sky-100 text-sky-700',
  }
  const dots = { active: 'bg-emerald-500', inactive: 'bg-amber-400', new: 'bg-sky-400' }
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${map[status]}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${dots[status]}`} />
      {label}
    </span>
  )
}

export default function ChildrenPage() {
  const router = useRouter()
  const t = useTranslations('b2b.pages.children')
  const ta = useTranslations('b2b.pages.children.archive')
  const locale = useLocale()
  const { profile, orgId, isAdmin, isLoading } = usePageAuth()
  // Money is shown to admins of an organization whose plan has finance: the same rule as the
  // Finance page, so the column never points at an upgrade screen.
  const { can } = usePlanGate()
  const canSeeMoney = isAdmin && can('org_finance')
  const [children, setChildren] = useState<ChildSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [showAddModal, setShowAddModal] = useState(false)
  // The dashboard's "Add child" lands here with the form already open.
  useOpenFromQuery('add', () => setShowAddModal(true))
  const [showImportModal, setShowImportModal] = useState(false)
  const [filter, setFilter] = useState<ChildFilter>(EMPTY_FILTER)
  const query = filter.query
  const setQuery = (q: string) => changeFilter({ ...filter, query: q })
  // the roster, or the children who left (administrators only)
  const [view, setView] = useState<'roster' | 'archive'>('roster')
  const [archiving, setArchiving] = useState<ChildSummary | null>(null)
  const [editingChildId, setEditingChildId] = useState<string | null>(null)
  const [nameDraft, setNameDraft] = useState('')
  const [savingNameId, setSavingNameId] = useState<string | null>(null)
  const { alert } = useAlert()

  // What was left on when the person went into a child's page comes back with them.
  useEffect(() => {
    if (orgId) setFilter(loadFilter(orgId))
  }, [orgId])

  const changeFilter = (next: ChildFilter) => {
    setFilter(next)
    if (orgId) saveFilter(orgId, next)
  }

  useEffect(() => {
    if (!isLoading && !profile) {
      router.push('/b2b/login')
      return
    }
    if (!isLoading && profile && orgId) {
      setLoading(true)
      apiClient
        .getChildren(orgId)
        .then((data) => setChildren(data))
        .catch(() => {
          // Keep the page usable; the backend/API client surfaces details elsewhere.
        })
        .finally(() => setLoading(false))
    }
  }, [isLoading, profile, orgId, router])

  const pay = useChildPayments(orgId, !isLoading && canSeeMoney, children)

  // After adding or importing, reload from the server: the list is derived there
  // (names, branch scope), so a local push would drift from what a refresh shows.
  const reloadChildren = () => {
    if (!orgId) return
    apiClient
      .getChildren(orgId)
      .then((data) => setChildren(data))
      .catch(() => {
        // The child was created; a failed refresh heals on the next page load.
      })
  }

  const handleArchived = (
    child: ChildSummary,
    result: { debt: number; canceledCharges: number }
  ) => {
    setArchiving(null)
    setChildren((prev) => prev.filter((c) => c.id !== child.id))
    alert(archivedMessage(ta, child.name, result, locale), { type: 'success' })
  }

  const handleStartEditName = (child: ChildSummary, e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setEditingChildId(child.id)
    setNameDraft(child.name)
  }

  const handleSaveName = async (childId: string) => {
    const trimmed = nameDraft.trim()
    if (!trimmed || !orgId) return
    setSavingNameId(childId)
    try {
      await apiClient.updateChildName(orgId, childId, trimmed)
      setChildren((prev) => prev.map((c) => (c.id === childId ? { ...c, name: trimmed } : c)))
      setEditingChildId(null)
    } catch (err) {
      alert(err instanceof Error ? err.message : t('editNameFailed'), { type: 'error' })
    } finally {
      setSavingNameId(null)
    }
  }

  if (loading) {
    return (
      <div className="p-6 lg:p-8 space-y-3 animate-pulse">
        <div className="h-6 bg-gray-200 rounded w-32" />
        <div className="h-10 bg-gray-100 rounded-xl w-full" />
        {[...Array(5)].map((_, i) => (
          <div key={i} className="h-16 bg-gray-100 rounded-xl" />
        ))}
      </div>
    )
  }

  const { groups: groupList, none: withoutGroup } = groupChoices(children)
  // A group that is gone (deleted since the filter was saved) must not leave the list empty.
  const groupGone =
    filter.group !== 'all' &&
    filter.group !== 'none' &&
    !groupList.some((g) => g.id === filter.group)
  const activeFilter: ChildFilter = groupGone ? { ...filter, group: 'all' } : filter
  const filtered = pay.apply(filterChildren(children, activeFilter))
  const narrowed = isFiltered(activeFilter) || pay.filter !== 'all'
  const joinedOn = (day?: string | null) =>
    day ? new Date(`${day}T00:00:00`).toLocaleDateString(locale) : null
  const counts = pay.counts

  const activeCount = children.filter((c) => (daysSince(c.lastActiveDate) ?? 99) <= 7).length
  const inactiveCount = children.filter((c) => getStatus(c) === 'inactive').length
  const statusLabels: Record<Status, string> = {
    active: t('statusActive'),
    inactive: t('statusInactive'),
    new: t('statusNew'),
  }

  return (
    <div className="p-6 lg:p-8 w-full">
      {/* Header */}
      {isAdmin && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label={ta('viewLabel')}
            className="inline-flex rounded-2xl bg-white p-1 shadow-sm ring-1 ring-gray-200"
          >
            {(['roster', 'archive'] as const).map((v) => (
              <button
                key={v}
                type="button"
                role="tab"
                aria-selected={view === v}
                onClick={() => setView(v)}
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-4 text-sm font-semibold transition-colors ${
                  view === v
                    ? 'bg-primary-600 text-white shadow-sm'
                    : 'text-gray-600 hover:bg-gray-50'
                }`}
              >
                {v === 'archive' && <Archive className="h-4 w-4" aria-hidden="true" />}
                {v === 'roster' ? ta('tabRoster', { count: children.length }) : ta('tabArchive')}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowImportModal(true)}
              className={`hidden sm:inline-flex ${secondaryButtonClass}`}
            >
              <Upload className="w-4 h-4" />
              {t('importFromFile')}
            </button>
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className={primaryButtonClass}
            >
              <UserPlus className="w-4 h-4" />
              {t('addChildButton')}
            </button>
          </div>
        </div>
      )}

      {view === 'archive' && orgId ? (
        <>
          <div className="relative mb-4">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={ta('searchPlaceholder')}
              aria-label={ta('searchPlaceholder')}
              className="w-full pl-11 pr-4 py-3 bg-white border border-gray-200 rounded-2xl text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500 placeholder:text-gray-400"
            />
          </div>
          <ArchivedChildrenList orgId={orgId} query={query} onRestored={reloadChildren} />
        </>
      ) : (
        <>
          {/* Stats row */}
          {children.length > 0 && (
            <div
              className={`grid grid-cols-1 gap-3 mb-5 ${counts ? 'sm:grid-cols-2 lg:grid-cols-4' : 'sm:grid-cols-3'}`}
            >
              <StatCard icon={Users} tone="sky" label={t('statTotal')} value={children.length} />
              <StatCard
                icon={CheckCircle2}
                tone="emerald"
                label={t('statActiveThisWeek')}
                value={activeCount}
              />
              <StatCard
                icon={Clock}
                tone="amber"
                label={t('statNeedsAttention')}
                value={inactiveCount}
              />
              {counts && (
                <StatCard
                  icon={Wallet}
                  tone="rose"
                  label={t('statUnpaid')}
                  value={
                    <>
                      {counts.owe}
                      {counts.owe > 0 && (
                        <span className="ml-2 text-xs font-medium text-gray-500">
                          {formatMoney(pay.owed, locale)}
                        </span>
                      )}
                    </>
                  }
                />
              )}
            </div>
          )}

          {/* Group and joining day: the quick ways to find a child in a long list */}
          {children.length > 0 && (
            <ChildrenFilterBar
              filter={activeFilter}
              onChange={changeFilter}
              groups={groupList}
              withoutGroup={withoutGroup}
              shown={filtered.length}
              total={children.length}
              noDate={withoutJoinDate(children)}
            />
          )}

          {/* Who has paid: filter the list by this month's payment */}
          {counts && (
            <PaymentFilterChips
              counts={counts}
              value={pay.filter}
              onChange={pay.setFilter}
              monthLabel={pay.monthLabel}
            />
          )}

          {/* Column headers */}
          {children.length > 0 && (
            <div className="hidden sm:flex items-center gap-3 px-4 mb-1">
              <span className="w-9 shrink-0" />
              {/* avatar spacer */}
              <span className="text-xs font-medium text-gray-400 uppercase tracking-wide flex-1 min-w-0">
                {t('columnStudent')}
              </span>
              <span className="text-xs font-medium text-gray-400 uppercase tracking-wide w-24 text-center">
                {t('columnStatus')}
              </span>
              {pay.enabled && (
                <span className="text-xs font-medium text-gray-400 uppercase tracking-wide w-28 text-center">
                  {t('columnPayment')}
                </span>
              )}
              <span className="text-xs font-medium text-gray-400 uppercase tracking-wide w-16 text-right">
                {t('columnTasks')}
              </span>
              <span className="text-xs font-medium text-gray-400 uppercase tracking-wide w-24 text-right">
                {t('columnJoined')}
              </span>
              <span className="text-xs font-medium text-gray-400 uppercase tracking-wide w-24 text-right">
                {t('columnLastActive')}
              </span>
              {isAdmin && <span className="w-10 shrink-0" />}
              {/* archive button spacer */}
              <span className="w-4 shrink-0" />
              {/* chevron spacer */}
            </div>
          )}

          {/* List */}
          {children.length === 0 ? (
            <EmptyState
              icon={Users}
              tone="sky"
              title={isAdmin ? t('emptyTitle') : t('noChildrenAssigned')}
              hint={isAdmin ? t('emptyHint') : t('assignedToOrg')}
              action={
                isAdmin ? (
                  <button
                    type="button"
                    onClick={() => setShowAddModal(true)}
                    className={primaryButtonClass}
                  >
                    <UserPlus className="w-4 h-4" />
                    {t('addChildButton')}
                  </button>
                ) : undefined
              }
            />
          ) : filtered.length === 0 ? (
            <div className="bg-white border border-gray-100 rounded-3xl p-12 text-center shadow-sm">
              <p className="text-sm text-gray-500">
                {query.trim() && !narrowed
                  ? t('noStudentsMatch', { query })
                  : narrowed
                    ? t('noMatchFilters')
                    : t('noStudentsInGroup')}
              </p>
              {narrowed && <p className="mt-1 text-xs text-gray-400">{t('noMatchFiltersHint')}</p>}
            </div>
          ) : (
            <div className="space-y-2.5">
              {filtered.map((child) => {
                const status = getStatus(child)
                const days = daysSince(child.lastActiveDate)
                const childHref = `/b2b/children/${child.id}${orgId ? `?orgId=${orgId}` : ''}`
                return (
                  <div
                    key={child.id}
                    onClick={() => router.push(childHref)}
                    className="flex items-center gap-3.5 px-4 py-3.5 bg-white border border-gray-100 rounded-2xl shadow-sm hover:border-primary-200 hover:shadow-md transition-all group cursor-pointer"
                  >
                    {/* Avatar */}
                    <GradientAvatar name={child.name} initials={getInitials(child.name)} />

                    {/* Name + age */}
                    <div className="flex-1 min-w-0">
                      {editingChildId === child.id ? (
                        <div
                          className="flex items-center gap-1.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="text"
                            value={nameDraft}
                            onChange={(e) => setNameDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleSaveName(child.id)
                              if (e.key === 'Escape') setEditingChildId(null)
                            }}
                            autoFocus
                            className="text-sm font-medium text-gray-900 border-b-2 border-primary-500 outline-none bg-transparent min-w-0 flex-1"
                          />
                          <button
                            onClick={() => handleSaveName(child.id)}
                            disabled={savingNameId === child.id || !nameDraft.trim()}
                            className="shrink-0 p-1 text-primary-600 hover:bg-primary-50 rounded disabled:opacity-50"
                          >
                            {savingNameId === child.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Check className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            onClick={() => setEditingChildId(null)}
                            disabled={savingNameId === child.id}
                            className="shrink-0 p-1 text-gray-400 hover:bg-gray-100 rounded"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <span className="text-[15px] font-semibold text-gray-900 truncate">
                            {child.name}
                          </span>
                          {child.age !== undefined && (
                            <span className="text-xs text-gray-400 shrink-0 bg-gray-100 rounded-full px-2 py-0.5">
                              {child.age}y
                            </span>
                          )}
                        </div>
                      )}
                      {(child.groups?.length ?? 0) > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {child.groups!.slice(0, 3).map((g) => (
                            <span
                              key={g.id}
                              className="inline-flex max-w-[10rem] items-center gap-1 truncate rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-600"
                            >
                              {g.color && (
                                <span
                                  aria-hidden="true"
                                  className="h-1.5 w-1.5 shrink-0 rounded-full"
                                  style={{ backgroundColor: g.color }}
                                />
                              )}
                              <span className="truncate">{g.name}</span>
                            </span>
                          ))}
                          {child.groups!.length > 3 && (
                            <span className="text-[11px] text-gray-400">
                              +{child.groups!.length - 3}
                            </span>
                          )}
                        </div>
                      )}
                      <div className="sm:hidden mt-1 flex flex-wrap items-center gap-1.5">
                        {joinedOn(child.enrolledAt) && (
                          <span className="text-xs text-gray-400">
                            {joinedOn(child.enrolledAt)}
                          </span>
                        )}
                        <StatusPill status={status} label={statusLabels[status]} />
                        {pay.enabled && (
                          <PaymentPill
                            view={pay.viewOf(child.id)}
                            label={pay.label(child.id)}
                            title={pay.title(child.id)}
                            onClick={pay.open}
                          />
                        )}
                      </div>
                    </div>

                    {/* Edit name — fixed column, aligned across every row */}
                    <div className="w-7 shrink-0 flex justify-center">
                      {editingChildId !== child.id && (
                        <button
                          onClick={(e) => handleStartEditName(child, e)}
                          className="p-1 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded transition-colors"
                          title={t('editName')}
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    {/* Status */}
                    <div className="hidden sm:flex w-24 justify-center shrink-0">
                      <StatusPill status={status} label={statusLabels[status]} />
                    </div>

                    {/* Payment this month */}
                    {pay.enabled && (
                      <div className="hidden sm:flex w-28 justify-center shrink-0">
                        <PaymentPill
                          view={pay.viewOf(child.id)}
                          label={pay.label(child.id)}
                          title={pay.title(child.id)}
                          onClick={pay.open}
                        />
                      </div>
                    )}

                    {/* Tasks */}
                    <div className="hidden sm:flex items-center justify-end gap-1 w-16 shrink-0">
                      <CheckCircle2 className="w-3.5 h-3.5 text-gray-300" />
                      <span className="text-xs text-gray-500">{child.completedTasksCount}</span>
                    </div>

                    {/* Joined */}
                    <div className="hidden sm:block w-24 text-right shrink-0">
                      <span className="text-xs text-gray-500">
                        {joinedOn(child.enrolledAt) ?? t('dash')}
                      </span>
                    </div>

                    {/* Last active */}
                    <div className="hidden sm:block w-24 text-right shrink-0">
                      <span className="text-xs text-gray-400">
                        {days === null
                          ? t('dash')
                          : days === 0
                            ? t('todayLabel')
                            : t('lastActiveDaysAgo', { days })}
                      </span>
                    </div>

                    {/* To the archive: administrators only */}
                    {isAdmin && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          setArchiving(child)
                        }}
                        className="shrink-0 p-2 text-gray-400 hover:text-amber-700 hover:bg-amber-50 rounded-lg transition-colors"
                        title={ta('action')}
                        aria-label={ta('action')}
                      >
                        <Archive className="w-4 h-4" />
                      </button>
                    )}

                    {/* Chevron */}
                    <ChevronRight className="w-4 h-4 text-gray-300 group-hover:text-gray-400 transition-colors shrink-0" />
                  </div>
                )
              })}
            </div>
          )}
        </>
      )}

      {isAdmin && orgId && archiving && (
        <ArchiveChildModal
          orgId={orgId}
          child={archiving}
          onClose={() => setArchiving(null)}
          onArchived={(result) => handleArchived(archiving, result)}
        />
      )}

      {isAdmin && orgId && (
        <>
          <AddChildModal
            isOpen={showAddModal}
            onClose={() => setShowAddModal(false)}
            orgId={orgId}
            onCreated={reloadChildren}
          />
          <ChildrenImportModal
            isOpen={showImportModal}
            onClose={() => setShowImportModal(false)}
            orgId={orgId}
            onImported={reloadChildren}
          />
        </>
      )}
    </div>
  )
}
