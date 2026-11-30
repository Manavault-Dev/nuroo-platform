'use client'

import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocale, useTranslations } from 'next-intl'
import { Loader2, X } from 'lucide-react'
import { apiClient } from '@/lib/b2b/api'
import { REACTION_EMOJI, type PostEngagement } from '@/lib/b2b/orgPosts'

type Tab = 'seen' | 'notSeen' | 'reactions'

interface Props {
  orgId: string
  postId: string
  onClose: () => void
}

/** Who has seen a post, who has not (worth a personal nudge), and who reacted. */
export function PostEngagementModal({ orgId, postId, onClose }: Props) {
  const t = useTranslations('b2b.pages.news')
  const locale = useLocale()
  const [data, setData] = useState<PostEngagement | null>(null)
  const [failed, setFailed] = useState(false)
  const [tab, setTab] = useState<Tab>('seen')

  const load = useCallback(async () => {
    setFailed(false)
    try {
      setData(await apiClient.getPostEngagement(orgId, postId))
    } catch {
      setFailed(true)
    }
  }, [orgId, postId])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const when = (iso: string | null) =>
    iso
      ? new Intl.DateTimeFormat(locale, {
          day: 'numeric',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        }).format(new Date(iso))
      : ''

  const tabs: Array<{ key: Tab; label: string; count: number }> = [
    { key: 'seen', label: t('tabSeen'), count: data?.seen.length ?? 0 },
    { key: 'notSeen', label: t('tabNotSeen'), count: data?.notSeen.length ?? 0 },
    { key: 'reactions', label: t('tabReactions'), count: data?.reactions.length ?? 0 },
  ]

  return createPortal(
    <div className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center sm:p-4">
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="engagement-title"
        className="relative w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl max-h-[85vh] flex flex-col"
      >
        <div className="flex items-center justify-between px-6 pt-5 pb-3">
          <h2 id="engagement-title" className="text-lg font-semibold text-gray-900">
            {t('engagementTitle')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('close')}
            className="p-2 -mr-2 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div role="tablist" className="flex gap-1 px-6 border-b border-gray-100">
          {tabs.map(({ key, label, count }) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              className={`px-3 pb-2.5 pt-1 text-sm font-medium border-b-2 -mb-px transition-colors ${
                tab === key
                  ? 'border-primary-600 text-primary-700'
                  : 'border-transparent text-gray-500 hover:text-gray-800'
              }`}
            >
              {label} <span className="tabular-nums text-gray-400">{data ? count : ''}</span>
            </button>
          ))}
        </div>

        <div className="px-6 py-4 overflow-y-auto min-h-[10rem]">
          {!data && !failed && (
            <div className="flex justify-center py-8">
              <Loader2 className="w-5 h-5 animate-spin text-gray-400" aria-label={t('loading')} />
            </div>
          )}
          {failed && (
            <div role="alert" className="rounded-xl bg-red-50 p-4 text-center">
              <p className="text-sm text-red-700">{t('engagementLoadFailed')}</p>
              <button
                type="button"
                onClick={() => void load()}
                className="mt-2 px-3 py-1.5 text-sm font-medium rounded-lg bg-white border border-red-200 text-red-700 hover:bg-red-50"
              >
                {t('retry')}
              </button>
            </div>
          )}

          {data && tab === 'seen' && (
            <List empty={t('engagementNobody')}>
              {data.seen.map((s) => (
                <Row key={s.uid} name={s.name} note={when(s.at)} />
              ))}
            </List>
          )}
          {data && tab === 'notSeen' && (
            <>
              {data.notSeen.length > 0 && (
                <p className="mb-3 text-xs text-gray-500">{t('notSeenHint')}</p>
              )}
              <List empty={t('engagementEveryoneSaw')}>
                {data.notSeen.map((s) => (
                  <Row key={s.uid} name={s.name} />
                ))}
              </List>
            </>
          )}
          {data && tab === 'reactions' && (
            <List empty={t('engagementNobody')}>
              {data.reactions.map((r) => (
                <Row
                  key={r.uid}
                  name={r.name}
                  note={when(r.at)}
                  lead={REACTION_EMOJI[r.type]}
                  leadLabel={t(`reactionNames.${r.type}`)}
                />
              ))}
            </List>
          )}
        </div>
      </div>
    </div>,
    document.body
  )
}

function List({ children, empty }: { children: React.ReactNode; empty: string }) {
  const items = Array.isArray(children) ? children : [children]
  if (items.length === 0) return <p className="py-6 text-center text-sm text-gray-500">{empty}</p>
  return <ul className="divide-y divide-gray-100">{children}</ul>
}

function Row({
  name,
  note,
  lead,
  leadLabel,
}: {
  name: string
  note?: string
  lead?: string
  leadLabel?: string
}) {
  return (
    <li className="flex items-center justify-between gap-3 py-2.5">
      <span className="flex min-w-0 items-center gap-2 text-sm text-gray-900">
        {lead && (
          <span role="img" aria-label={leadLabel} className="text-base">
            {lead}
          </span>
        )}
        <span className="truncate">{name}</span>
      </span>
      {note && <span className="shrink-0 text-xs text-gray-400 tabular-nums">{note}</span>}
    </li>
  )
}
