'use client'

import { Eye, Layers, Lock, Megaphone, MessageCircle, Palette, Pin, Play } from 'lucide-react'
import { AuthImage } from './AuthImage'
import {
  coverOf,
  formatDuration,
  hasPicture,
  type OrgPost,
  type OrgPostType,
} from '@/lib/b2b/orgPosts'

const TYPE: Record<OrgPostType, { Icon: typeof Megaphone; plain: string; chip: string }> = {
  announcement: {
    Icon: Megaphone,
    plain: 'bg-amber-50 text-amber-900',
    chip: 'bg-amber-500/90 text-white',
  },
  activity_update: {
    Icon: Palette,
    plain: 'bg-primary-50 text-primary-900',
    chip: 'bg-primary-600/90 text-white',
  },
  child_update: {
    Icon: Lock,
    plain: 'bg-violet-50 text-violet-900',
    chip: 'bg-violet-600/90 text-white',
  },
}

interface Props {
  post: OrgPost
  typeLabel: string
  audienceLabel: string
  /** already formatted for the reader */
  dateLabel: string
  /** loads the small picture of the cover (needs the user's login) */
  loadCover: (mediaId: string) => Promise<string>
  openLabel: string
  /** "Pinned", when it heads the feed */
  pinnedLabel?: string | null
  onOpen: () => void
}

/**
 * One post in the gallery, like a tile of a photo feed: its first picture (or a
 * coloured tile with the text when there is none), a few signs on top, and the
 * date and how families responded on hover or focus.
 */
export function PostTile({
  post,
  typeLabel,
  audienceLabel,
  dateLabel,
  loadCover,
  openLabel,
  pinnedLabel,
  onOpen,
}: Props) {
  const cover = coverOf(post)
  const { Icon, plain, chip } = TYPE[post.type]
  const unread = post.replies?.unread ?? 0
  const seen = post.engagement?.seen ?? 0
  const recipients = post.engagement?.recipients ?? null
  const label = [
    pinnedLabel,
    typeLabel,
    audienceLabel,
    post.title ?? post.body.slice(0, 80),
    dateLabel,
  ]
    .filter(Boolean)
    .join('. ')

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`${openLabel}: ${label}`}
      className="group relative block aspect-[4/5] w-full overflow-hidden rounded-xl bg-gray-100 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2"
    >
      {cover ? (
        hasPicture(cover) ? (
          <AuthImage
            load={() => loadCover(cover.media.id)}
            cacheKey={`${post.id}:${cover.media.id}:tile`}
            alt=""
            className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="absolute inset-0 bg-gray-800" />
        )
      ) : (
        <div className={`absolute inset-0 flex flex-col justify-center gap-2 p-4 ${plain}`}>
          {post.title && (
            <p className="line-clamp-3 text-sm font-semibold leading-snug break-words">
              {post.title}
            </p>
          )}
          <p
            className={`text-[13px] leading-snug opacity-80 break-words ${post.title ? 'line-clamp-5' : 'line-clamp-6'}`}
          >
            {post.body}
          </p>
        </div>
      )}

      {/* signs on top */}
      <span className="absolute left-2 top-2 flex items-center gap-1">
        {pinnedLabel && (
          <span
            className="inline-flex items-center rounded-full bg-gray-900/85 p-1.5 text-white shadow-sm"
            title={pinnedLabel}
          >
            <Pin className="h-3 w-3" aria-hidden="true" />
          </span>
        )}
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-semibold shadow-sm ${chip}`}
        >
          <Icon className="h-3 w-3" aria-hidden="true" />
          <span className="max-w-[7rem] truncate">{typeLabel}</span>
        </span>
      </span>
      {cover && cover.count > 1 && (
        <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-black/55 px-2 py-1 text-[11px] font-semibold text-white">
          <Layers className="h-3 w-3" aria-hidden="true" />
          {cover.count}
        </span>
      )}
      {cover?.isVideo && (
        <span
          className="pointer-events-none absolute inset-0 flex items-center justify-center"
          aria-hidden="true"
        >
          <span className="rounded-full bg-black/55 p-3 text-white ring-1 ring-white/60">
            <Play className="h-5 w-5 fill-current" />
          </span>
        </span>
      )}
      {cover?.isVideo && formatDuration(cover.media.duration) && (
        <span className="absolute bottom-2 right-2 rounded bg-black/65 px-1.5 py-0.5 text-[11px] font-medium text-white tabular-nums group-hover:opacity-0">
          {formatDuration(cover.media.duration)}
        </span>
      )}

      {/* a family wrote back */}
      {unread > 0 && (
        <span
          className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-full bg-rose-600 px-2 py-1 text-[11px] font-bold text-white shadow-sm group-hover:opacity-0 group-focus-visible:opacity-0"
          aria-hidden="true"
        >
          <MessageCircle className="h-3 w-3" />
          {unread}
        </span>
      )}

      {/* on hover or focus: when, to whom, how it was received */}
      <span className="absolute inset-x-0 bottom-0 flex flex-col gap-1 bg-gradient-to-t from-black/75 via-black/40 to-transparent px-3 pb-2.5 pt-10 text-white opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100">
        <span className="truncate text-xs font-semibold">{audienceLabel}</span>
        <span className="flex items-center gap-3 text-[11px] text-white/85">
          <span className="truncate">{dateLabel}</span>
          <span className="ml-auto inline-flex items-center gap-1 tabular-nums">
            <Eye className="h-3 w-3" aria-hidden="true" />
            {recipients === null ? seen : `${seen}/${recipients}`}
          </span>
          {unread > 0 && (
            <span className="inline-flex items-center gap-1 tabular-nums text-rose-200">
              <MessageCircle className="h-3 w-3" aria-hidden="true" />
              {unread}
            </span>
          )}
        </span>
      </span>
    </button>
  )
}
