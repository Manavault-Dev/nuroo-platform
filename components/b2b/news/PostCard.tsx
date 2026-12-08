'use client'

import type { ReactNode } from 'react'
import { Megaphone, Palette, Lock, Pin } from 'lucide-react'
import type { OrgPostType } from '@/lib/b2b/orgPosts'

const TYPE_STYLE: Record<OrgPostType, { cls: string; Icon: typeof Megaphone }> = {
  announcement: { cls: 'bg-amber-50 text-amber-700 border-amber-100', Icon: Megaphone },
  activity_update: { cls: 'bg-primary-50 text-primary-700 border-primary-100', Icon: Palette },
  child_update: { cls: 'bg-violet-50 text-violet-700 border-violet-100', Icon: Lock },
}

export interface PostCardProps {
  type: OrgPostType
  typeLabel: string
  audienceLabel: string
  title: string | null
  body: string
  /** photos of the post, already rendered */
  photos?: ReactNode
  /** how families responded (staff list only) */
  engagement?: ReactNode
  authorName: string
  /** already formatted for the reader's locale */
  dateLabel: string
  editedLabel?: string | null
  /** "Pinned", when it heads the feed */
  pinnedLabel?: string | null
  actions?: ReactNode
}

/** One post, as it appears in the staff list and in the preview. */
export function PostCard({
  type,
  typeLabel,
  audienceLabel,
  title,
  body,
  photos,
  engagement,
  authorName,
  dateLabel,
  editedLabel,
  pinnedLabel,
  actions,
}: PostCardProps) {
  const { cls, Icon } = TYPE_STYLE[type]
  return (
    <article className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${cls}`}
        >
          <Icon className="w-3.5 h-3.5" aria-hidden="true" />
          {typeLabel}
        </span>
        {pinnedLabel && (
          <span className="inline-flex items-center gap-1 rounded-full bg-gray-900 px-2.5 py-1 text-xs font-semibold text-white">
            <Pin className="h-3 w-3" aria-hidden="true" />
            {pinnedLabel}
          </span>
        )}
        <span className="text-xs font-medium text-gray-500">{audienceLabel}</span>
        {actions && <div className="ml-auto flex items-center gap-1">{actions}</div>}
      </header>

      {title && <h3 className="mt-3 text-base font-semibold text-gray-900 break-words">{title}</h3>}
      {body && (
        <p className="mt-2 text-sm leading-relaxed text-gray-700 whitespace-pre-wrap break-words">
          {body}
        </p>
      )}
      {photos}
      {engagement}

      <footer className="mt-4 text-xs text-gray-400">
        {[authorName, dateLabel, editedLabel].filter(Boolean).join(' · ')}
      </footer>
    </article>
  )
}
