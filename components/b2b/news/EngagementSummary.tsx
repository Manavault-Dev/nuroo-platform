'use client'

import { useTranslations } from 'next-intl'
import { Eye, MessageCircle } from 'lucide-react'
import { REACTION_EMOJI, REACTION_KINDS, type OrgPost } from '@/lib/b2b/orgPosts'

interface Props {
  post: OrgPost
  /** absent on a colleague's post: the numbers are shown, the details are the author's */
  onOpen?: () => void
  onOpenReplies?: () => void
}

/** "Seen by 18 of 24 · ❤️ 5 👍 2" under a post — opens the details. */
export function EngagementSummary({ post, onOpen, onOpenReplies }: Props) {
  const t = useTranslations('b2b.pages.news')
  const seen = post.engagement?.seen ?? 0
  const recipients = post.engagement?.recipients ?? null
  const reactions = REACTION_KINDS.filter((k) => (post.reactions?.[k] ?? 0) > 0)

  const threads = post.replies?.threads ?? 0
  const unread = post.replies?.unread ?? 0

  const summaryClass =
    'mt-3 flex w-full flex-wrap items-center gap-x-4 gap-y-1 rounded-xl bg-gray-50 px-3 py-2 text-left text-xs text-gray-600'
  const summary = (
    <>
      <span className="inline-flex items-center gap-1.5 tabular-nums">
        <Eye className="w-3.5 h-3.5 text-gray-400" aria-hidden="true" />
        {recipients
          ? t('engagementSeenOf', { seen: Math.min(seen, recipients), recipients })
          : t('engagementSeen', { seen })}
      </span>
      {reactions.length > 0 ? (
        <span className="inline-flex items-center gap-3 tabular-nums">
          {reactions.map((kind) => (
            <span key={kind} className="inline-flex items-center gap-1">
              <span aria-hidden="true">{REACTION_EMOJI[kind]}</span>
              <span>
                <span className="sr-only">{t(`reactionNames.${kind}`)}: </span>
                {post.reactions?.[kind]}
              </span>
            </span>
          ))}
        </span>
      ) : (
        <span className="text-gray-400">{t('noReactionsYet')}</span>
      )}
    </>
  )

  return (
    <>
      {onOpen ? (
        <button
          type="button"
          onClick={onOpen}
          className={`${summaryClass} hover:bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500`}
          aria-label={t('engagementOpen')}
        >
          {summary}
        </button>
      ) : (
        <div className={summaryClass}>{summary}</div>
      )}
      {onOpenReplies && threads > 0 && (
        <button
          type="button"
          onClick={onOpenReplies}
          className="mt-2 flex w-full items-center gap-2 rounded-xl bg-gray-50 px-3 py-2 text-left text-xs text-gray-600 hover:bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
        >
          <MessageCircle className="w-3.5 h-3.5 text-gray-400" aria-hidden="true" />
          <span className="tabular-nums">{t('repliesSummary', { count: threads })}</span>
          {unread > 0 && (
            <span className="ml-auto rounded-full bg-primary-600 px-2 py-0.5 font-semibold text-white tabular-nums">
              {t('repliesNew', { count: unread })}
            </span>
          )}
        </button>
      )}
    </>
  )
}
