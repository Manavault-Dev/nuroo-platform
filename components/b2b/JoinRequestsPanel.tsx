'use client'

import { useCallback, useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Check, Loader2, UserCheck, X } from 'lucide-react'
import { apiClient, type ChildSummary, type JoinRequestItem } from '@/lib/b2b/api'
import { Analytics } from '@/lib/analytics'
import { useAlert } from '@/components/ui/AlertDialog'

const REASON_KEYS: Record<string, string> = {
  approval_required: 'reasonApprovalRequired',
  ambiguous_match: 'reasonAmbiguous',
  already_connected: 'reasonAlreadyConnected',
  limit_reached: 'reasonLimitReached',
}

function formatDob(iso: string): string {
  const [y, m, d] = iso.split('-')
  return y && m && d ? `${d}.${m}.${y}` : iso
}

/**
 * Parents who came through the group link and need a person to decide: the
 * organization asked to confirm everyone, or it is unclear which child they mean.
 */
export function JoinRequestsPanel({
  orgId,
  refreshKey,
  onDecided,
}: {
  orgId: string
  /** Changes when the parent link card changed something that affects the list. */
  refreshKey: number
  onDecided: () => void
}) {
  const t = useTranslations('b2b.pages.invites.joinLink')
  const { alert } = useAlert()
  const [requests, setRequests] = useState<JoinRequestItem[] | null>(null)
  const [freeChildren, setFreeChildren] = useState<ChildSummary[]>([])
  const [busyId, setBusyId] = useState<string | null>(null)
  const [pick, setPick] = useState<Record<string, string>>({})

  const load = useCallback(async () => {
    try {
      const [res, children] = await Promise.all([
        apiClient.getJoinRequests(orgId),
        apiClient.getChildren(orgId).catch(() => [] as ChildSummary[]),
      ])
      setRequests(res.requests)
      setFreeChildren(children.filter((c) => !c.parentId))
    } catch (err) {
      setRequests([])
      alert(err instanceof Error ? err.message : t('failed'), { type: 'error' })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgId])

  useEffect(() => {
    void load()
  }, [load, refreshKey])

  const decide = async (
    request: JoinRequestItem,
    decision: 'approve' | 'reject',
    childId: string | null
  ) => {
    setBusyId(request.id)
    try {
      if (decision === 'approve') await apiClient.approveJoinRequest(orgId, request.id, childId)
      else await apiClient.rejectJoinRequest(orgId, request.id)
      Analytics.organizationJoinRequestDecided({
        decision: decision === 'approve' ? 'approved' : 'rejected',
      })
      await load()
      onDecided()
    } catch (err) {
      alert(err instanceof Error ? err.message : t('failed'), { type: 'error' })
    } finally {
      setBusyId(null)
    }
  }

  return (
    <section className="bg-white rounded-3xl border border-gray-100 shadow-sm p-5 sm:p-6">
      <h3 className="text-base font-semibold text-gray-900">
        {t('requestsTitle')}
        {requests && requests.length > 0 && (
          <span className="ml-2 inline-flex min-w-5 justify-center rounded-full bg-primary-600 px-1.5 text-xs font-semibold text-white">
            {requests.length}
          </span>
        )}
      </h3>
      <p className="text-sm text-gray-500 mt-1">{t('requestsSubtitle')}</p>

      {requests === null ? (
        <div className="py-8 flex justify-center">
          <Loader2 className="w-5 h-5 animate-spin text-gray-400" />
        </div>
      ) : requests.length === 0 ? (
        <p className="mt-4 text-sm text-gray-500 rounded-lg bg-gray-50 px-4 py-6 text-center">
          {t('requestsEmpty')}
        </p>
      ) : (
        <ul className="mt-4 space-y-3">
          {requests.map((r) => {
            const busy = busyId === r.id
            const picked = pick[r.id] ?? ''
            return (
              <li key={r.id} className="rounded-lg border border-gray-200 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-medium text-gray-900">{r.childName}</p>
                    <p className="text-xs text-gray-500">
                      {t('bornOn', { date: formatDob(r.dateOfBirth) })}
                    </p>
                    <p className="text-xs text-gray-500 mt-1">
                      {t('parentLabel')}: {r.parentName || r.parentEmail || '—'}
                      {r.parentName && r.parentEmail ? ` · ${r.parentEmail}` : ''}
                    </p>
                  </div>
                  <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700 ring-1 ring-amber-200">
                    {t(REASON_KEYS[r.reason] ?? 'reasonApprovalRequired')}
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {r.suggestedChild ? (
                    <>
                      <button
                        disabled={busy}
                        onClick={() => void decide(r, 'approve', r.suggestedChild!.id)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-primary-600 text-white text-sm font-semibold rounded-lg hover:bg-primary-700 disabled:opacity-50"
                      >
                        <UserCheck className="w-4 h-4" />
                        {t('approveSuggested', { name: r.suggestedChild.name })}
                      </button>
                      <button
                        disabled={busy}
                        onClick={() => void decide(r, 'approve', null)}
                        className="px-3.5 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 disabled:opacity-50"
                      >
                        {t('approveAsNew')}
                      </button>
                    </>
                  ) : (
                    <button
                      disabled={busy}
                      onClick={() => void decide(r, 'approve', null)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-primary-600 text-white text-sm font-semibold rounded-lg hover:bg-primary-700 disabled:opacity-50"
                    >
                      <Check className="w-4 h-4" />
                      {t('approveNew')}
                    </button>
                  )}
                  <button
                    disabled={busy}
                    onClick={() => void decide(r, 'reject', null)}
                    className="inline-flex items-center gap-1 px-3 py-2 text-sm text-gray-500 hover:text-red-600 disabled:opacity-50"
                  >
                    <X className="w-4 h-4" />
                    {t('reject')}
                  </button>
                  {busy && <Loader2 className="w-4 h-4 animate-spin text-gray-400" />}
                </div>

                {freeChildren.length > 0 && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-gray-100 pt-3">
                    <label htmlFor={`pick-${r.id}`} className="text-xs text-gray-500">
                      {t('linkToExisting')}
                    </label>
                    <select
                      id={`pick-${r.id}`}
                      value={picked}
                      disabled={busy}
                      onChange={(e) => setPick((prev) => ({ ...prev, [r.id]: e.target.value }))}
                      className="min-w-0 max-w-[14rem] rounded-lg border border-gray-300 px-2.5 py-1.5 text-sm"
                    >
                      <option value="">{t('chooseChild')}</option>
                      {freeChildren.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                    <button
                      disabled={busy || !picked}
                      onClick={() => void decide(r, 'approve', picked)}
                      className="px-3 py-1.5 text-sm font-medium text-primary-700 bg-primary-50 rounded-lg hover:bg-primary-100 disabled:opacity-50"
                    >
                      {t('connect')}
                    </button>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
