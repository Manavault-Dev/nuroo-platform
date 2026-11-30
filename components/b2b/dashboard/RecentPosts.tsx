'use client'

import { Link } from '@/i18n/navigation'
import { useLocale, useTranslations } from 'next-intl'
import { Eye, Image as ImageIcon, Megaphone, MessageCircle, Play, Plus } from 'lucide-react'
import type { OrgPost } from '@/lib/b2b/orgPosts'

interface Props {
  posts: OrgPost[]
  newPostHref: string
  allPostsHref: string
}

/** The latest news the organization sent, with how many families saw each. */
export function RecentPosts({ posts, newPostHref, allPostsHref }: Props) {
  const t = useTranslations('b2b.pages.dashboard')
  const locale = useLocale()
  const formatDate = (iso: string) =>
    new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(new Date(iso))

  return (
    <section
      aria-labelledby="recent-posts-title"
      className="flex flex-col rounded-3xl border border-gray-100 bg-white shadow-sm"
    >
      <div className="flex items-center justify-between gap-3 px-5 pt-5 sm:px-6">
        <h2
          id="recent-posts-title"
          className="flex items-center gap-2.5 text-base font-bold text-gray-900"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100">
            <Megaphone className="h-5 w-5 text-amber-600" aria-hidden="true" />
          </span>
          {t('recentPostsTitle')}
        </h2>
        {posts.length > 0 && (
          <Link
            href={allPostsHref}
            className="text-xs font-semibold text-primary-600 hover:text-primary-700"
          >
            {t('recentPostsAll')}
          </Link>
        )}
      </div>

      {posts.length === 0 ? (
        <div className="px-5 py-8 text-center sm:px-6">
          <p className="text-sm font-semibold text-gray-900">{t('recentPostsEmpty')}</p>
          <p className="mx-auto mt-1 max-w-xs text-xs text-gray-500">
            {t('recentPostsEmptyDetail')}
          </p>
          <Link
            href={newPostHref}
            className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-primary-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-primary-700"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t('qaPost')}
          </Link>
        </div>
      ) : (
        <ul className="mt-2 divide-y divide-gray-100 pb-1">
          {posts.map((post) => {
            const videos = post.media.filter((m) => m.kind === 'video').length
            const photos = post.media.length - videos
            const seen = post.engagement?.seen ?? 0
            const recipients = post.engagement?.recipients
            const unread = post.replies?.unread ?? 0
            return (
              <li key={post.id}>
                <Link
                  href={allPostsHref}
                  className="block px-5 py-3.5 transition-colors hover:bg-gray-50 sm:px-6"
                >
                  <p className="truncate text-sm font-semibold text-gray-900">
                    {post.title || post.body || t('recentPostsMediaOnly')}
                  </p>
                  {post.title && post.body && (
                    <p className="mt-0.5 line-clamp-1 text-xs text-gray-500">{post.body}</p>
                  )}
                  <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-400">
                    <span>{formatDate(post.createdAt)}</span>
                    {photos > 0 && (
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <ImageIcon className="h-3 w-3" aria-hidden="true" />
                        {photos}
                      </span>
                    )}
                    {videos > 0 && (
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Play className="h-3 w-3" aria-hidden="true" />
                        {videos}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Eye className="h-3 w-3" aria-hidden="true" />
                      {typeof recipients === 'number' ? `${seen}/${recipients}` : seen}
                    </span>
                    {unread > 0 && (
                      <span className="inline-flex items-center gap-1 font-semibold text-rose-600 tabular-nums">
                        <MessageCircle className="h-3 w-3" aria-hidden="true" />
                        {unread}
                      </span>
                    )}
                  </p>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
