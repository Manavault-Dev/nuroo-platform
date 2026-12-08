'use client'

import { useEffect, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { Archive, ChevronRight, Loader2, Phone, Trash2, Undo2 } from 'lucide-react'
import { useRouter } from '@/i18n/navigation'
import { useAlert } from '@/components/ui/AlertDialog'
import { EmptyState, GradientAvatar } from '@/components/ui/soft'
import { ApiError, apiClient, type ArchivedChild } from '@/lib/b2b/api'
import { formatDay, formatMoney } from '@/lib/b2b/expenseForm'

const initials = (name: string) =>
  name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)

interface Props {
  orgId: string
  query: string
  /** a child came back to the roster */
  onRestored: () => void
}

/**
 * The children who left: why, when, who put them away, and what they still owe. Each comes back
 * with one click, with the parent and the groups it had, or is deleted for good with the bin
 * (not while it still owes).
 */
export function ArchivedChildrenList({ orgId, query, onRestored }: Props) {
  const t = useTranslations('b2b.pages.children.archive')
  const locale = useLocale()
  const router = useRouter()
  const { alert, confirm } = useAlert()
  const [children, setChildren] = useState<ArchivedChild[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [restoring, setRestoring] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    apiClient
      .getArchivedChildren(orgId)
      .then((r) => live && setChildren(r.children))
      .catch(() => live && setFailed(true))
    return () => {
      live = false
    }
  }, [orgId])

  const restore = async (child: ArchivedChild) => {
    if (!(await confirm(t('restoreConfirm', { name: child.name })))) return
    setRestoring(child.childId)
    try {
      const r = await apiClient.restoreChild(orgId, child.childId)
      setChildren((prev) => prev?.filter((c) => c.childId !== child.childId) ?? null)
      onRestored()
      alert(
        [
          t('restored', { name: child.name }),
          r.parentReconnected ? t('restoredParent') : '',
          r.groupsRestored > 0 ? t('restoredGroups', { count: r.groupsRestored }) : '',
        ]
          .filter(Boolean)
          .join(' '),
        { type: 'success' }
      )
    } catch (err) {
      const limit = err instanceof ApiError && err.code === 'PLAN_LIMIT'
      alert(limit ? t('restoreLimit') : err instanceof Error ? err.message : t('restoreFailed'), {
        type: 'error',
      })
    } finally {
      setRestoring(null)
    }
  }

  const remove = async (child: ArchivedChild) => {
    const ok = await confirm(t('deleteConfirm'), {
      title: t('deleteTitle', { name: child.name }),
      confirmLabel: t('deleteForever'),
    })
    if (!ok) return
    setDeleting(child.childId)
    try {
      const r = await apiClient.deleteArchivedChild(orgId, child.childId)
      if (r.deleted.includes(child.childId)) {
        setChildren((prev) => prev?.filter((c) => c.childId !== child.childId) ?? null)
        alert(t('deleted', { name: child.name }), { type: 'success' })
      } else {
        alert(r.notDeleted[0]?.reason === 'debt' ? t('deleteDebt') : t('deleteFailed'), {
          type: 'error',
        })
      }
    } catch (err) {
      alert(err instanceof Error && err.message ? err.message : t('deleteFailed'), {
        type: 'error',
      })
    } finally {
      setDeleting(null)
    }
  }

  if (failed) {
    return (
      <p className="rounded-2xl border border-dashed border-gray-200 px-4 py-8 text-center text-sm text-gray-500">
        {t('loadFailed')}
      </p>
    )
  }
  if (!children) {
    return (
      <div className="space-y-2.5 animate-pulse" aria-busy="true">
        {[...Array(3)].map((_, i) => (
          <div key={i} className="h-16 rounded-2xl bg-gray-100" />
        ))}
      </div>
    )
  }
  if (children.length === 0) {
    return <EmptyState icon={Archive} tone="gray" title={t('emptyTitle')} hint={t('emptyHint')} />
  }

  const q = query.trim().toLowerCase()
  const shown = q ? children.filter((c) => c.name.toLowerCase().includes(q)) : children
  if (shown.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-gray-200 px-4 py-8 text-center text-sm text-gray-500">
        {t('noMatch', { query })}
      </p>
    )
  }

  return (
    <ul className="space-y-2.5">
      {shown.map((child) => {
        const href = `/b2b/children/${child.childId}?orgId=${orgId}`
        const when = child.leftOn ? formatDay(child.leftOn, locale) : null
        const owes = child.debt > 0
        const busy = restoring === child.childId || deleting === child.childId
        return (
          <li
            key={child.childId}
            className="flex flex-wrap items-center gap-x-3.5 gap-y-2 rounded-2xl border border-gray-100 bg-white px-4 py-3.5 shadow-sm"
          >
            <GradientAvatar name={child.name} initials={initials(child.name)} />
            <div className="min-w-0 flex-1 basis-40">
              <p className="truncate text-[15px] font-semibold text-gray-700">{child.name}</p>
              <p className="text-xs text-gray-500">
                {t(`reasons.${child.reason}`)}
                {when && ` · ${t('leftOnShort', { date: when })}`}
                {child.archivedByName && ` · ${child.archivedByName}`}
              </p>
              {child.note && (
                <p className="mt-0.5 line-clamp-2 text-xs italic text-gray-400">{child.note}</p>
              )}
              {child.parent && (child.parent.name || child.parent.phone) && (
                <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-gray-500">
                  <span>{t('parent', { name: child.parent.name ?? '—' })}</span>
                  {child.parent.phone && (
                    <a
                      href={`tel:${child.parent.phone.replace(/[^\d+]/g, '')}`}
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-1 font-medium text-primary-700 hover:underline"
                    >
                      <Phone className="h-3 w-3" aria-hidden="true" />
                      {child.parent.phone}
                    </a>
                  )}
                </p>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-1 max-sm:w-full max-sm:justify-end">
              {owes && (
                <span
                  className="mr-2 shrink-0 rounded-full bg-rose-50 px-2.5 py-1 text-xs font-semibold tabular-nums text-rose-700 max-sm:mr-auto"
                  title={t('debtTitle')}
                >
                  {t('debt', { amount: formatMoney(child.debt, locale) })}
                </span>
              )}
              <button
                type="button"
                onClick={() => restore(child)}
                disabled={busy}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-primary-700 transition-colors hover:bg-primary-50 disabled:opacity-50"
              >
                {restoring === child.childId ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Undo2 className="h-4 w-4" aria-hidden="true" />
                )}
                {t('restore')}
              </button>
              <button
                type="button"
                onClick={() => void remove(child)}
                disabled={busy || owes}
                aria-label={t('delete')}
                title={owes ? t('deleteDebt') : t('delete')}
                className="rounded-xl p-2.5 text-gray-400 transition-colors hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-gray-400"
              >
                {deleting === child.childId ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                onClick={() => router.push(href)}
                aria-label={t('openProfile')}
                title={t('openProfile')}
                className="rounded-xl p-2.5 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
