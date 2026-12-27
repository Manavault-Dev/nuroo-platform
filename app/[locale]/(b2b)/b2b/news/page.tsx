'use client'

import { EmptyState, primaryButtonClass, secondaryButtonClass } from '@/components/ui/soft'
import { Archive, LayoutGrid, List, Loader2, Megaphone, Plus, Search, X } from 'lucide-react'
import { apiClient } from '@/lib/b2b/api'
import { ToastContainer } from '@/components/ui/Toast'
import { PostDetailModal } from '@/components/b2b/news/PostDetailModal'
import { PostTile } from '@/components/b2b/news/PostTile'
import { PostComposer } from '@/components/b2b/news/PostComposer'
import { PostEngagementModal } from '@/components/b2b/news/PostEngagementModal'
import { PostRepliesModal } from '@/components/b2b/news/PostRepliesModal'
import { useNewsPage } from './useNewsPage'

const b = (chunks: React.ReactNode) => <strong className="font-bold text-gray-900">{chunks}</strong>

export default function NewsPage() {
  const ctx = useNewsPage()
  const {
    t,
    orgId,
    isAdmin,
    authLoading,
    toasts,
    posts,
    setPosts,
    nextCursor,
    loading,
    loadingMore,
    loadError,
    section,
    chooseSection,
    archived,
    groups,
    children,
    view,
    typeFilter,
    setTypeFilter,
    query,
    setQuery,
    setOpenId,
    chooseView,
    engagementFor,
    setEngagementFor,
    repliesFor,
    setRepliesFor,
    composer,
    setComposer,
    loadFirstPage,
    loadMore,
    audienceLabel,
    typeLabel,
    formatDate,
    visiblePosts,
    filtering,
    openIndex,
    openPost,
    handleCreate,
    handleUpdate,
    renderCard,
    chips,
    stats,
  } = ctx

  if (authLoading || (loading && posts.length === 0 && !loadError)) {
    return (
      <div className="p-4 sm:p-6 lg:p-8" aria-busy="true">
        <span className="sr-only">{t('loading')}</span>
        <div className="mb-5 h-11 w-full max-w-sm rounded-xl bg-gray-100 animate-pulse" />
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4 2xl:grid-cols-5">
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
            <div key={i} className="aspect-[4/5] rounded-xl bg-gray-100 animate-pulse" />
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8">
      {/* The page title is already in the top bar: no second title here. */}
      <div className="flex flex-wrap items-center gap-3">
        <div
          role="tablist"
          aria-label={t('sectionLabel')}
          className="inline-flex shrink-0 rounded-2xl bg-white p-1 shadow-sm ring-1 ring-gray-200"
        >
          {(['feed', 'archive'] as const).map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={section === key}
              onClick={() => chooseSection(key)}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-4 text-sm font-semibold transition-colors ${
                section === key
                  ? 'bg-primary-600 text-white shadow-sm'
                  : 'text-gray-600 hover:bg-gray-50'
              }`}
            >
              {key === 'archive' && <Archive className="h-4 w-4" aria-hidden="true" />}
              {key === 'feed' ? t('tabFeed') : t('tabArchive')}
            </button>
          ))}
        </div>
        <div className="relative min-w-0 flex-1 basis-60 sm:max-w-sm">
          <Search
            className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
            aria-hidden="true"
          />
          <input
            type="search"
            id="news-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('searchPlaceholder')}
            aria-label={t('searchPlaceholder')}
            className="w-full rounded-2xl border border-gray-200 bg-white py-3 pl-11 pr-9 text-sm text-gray-900 shadow-sm placeholder:text-gray-400 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label={t('clearSearch')}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setComposer({ mode: 'create' })}
            className={primaryButtonClass}
          >
            <Plus className="w-4 h-4" aria-hidden="true" /> {t('newPost')}
          </button>
        </div>
      </div>

      {stats && (archived ? stats.archive.total > 0 : stats.feed.total > 0) && (
        <p className="mt-4 flex flex-wrap items-baseline gap-x-2 text-base text-gray-600">
          {archived ? (
            t.rich('statsArchive', { count: stats.archive.total, b })
          ) : (
            <>
              <span>{t.rich('statsTotal', { total: stats.feed.total, b })}</span>
              <span aria-hidden="true" className="text-gray-300">
                ·
              </span>
              <span>
                {stats.feed.thisMonth > 0
                  ? t.rich('statsMonth', { count: stats.feed.thisMonth, b })
                  : t('statsMonthNone')}
              </span>
            </>
          )}
        </p>
      )}

      <div className="mb-5 mt-3 flex items-center gap-3">
        <div
          role="tablist"
          aria-label={t('filterLabel')}
          className="-mx-1 flex min-w-0 flex-1 gap-1.5 overflow-x-auto px-1 py-1"
        >
          {chips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              role="tab"
              aria-selected={typeFilter === chip.key}
              onClick={() => setTypeFilter(chip.key)}
              className={`min-h-[40px] shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition-all ${
                typeFilter === chip.key
                  ? 'bg-primary-600 text-white shadow-md shadow-primary-600/20'
                  : 'bg-white text-gray-600 ring-1 ring-gray-200 hover:bg-gray-50'
              }`}
            >
              {chip.label}
              {chip.count !== null && (
                <span
                  className={`ml-1.5 tabular-nums ${
                    typeFilter === chip.key ? 'text-white/80' : 'text-gray-400'
                  }`}
                >
                  {chip.count}
                </span>
              )}
            </button>
          ))}
        </div>
        <div
          role="group"
          aria-label={t('viewLabel')}
          className="inline-flex shrink-0 rounded-2xl bg-white p-1 shadow-sm ring-1 ring-gray-200"
        >
          {(
            [
              { key: 'grid', Icon: LayoutGrid, label: t('viewGrid') },
              { key: 'list', Icon: List, label: t('viewList') },
            ] as const
          ).map(({ key, Icon, label }) => (
            <button
              key={key}
              type="button"
              onClick={() => chooseView(key)}
              aria-pressed={view === key}
              aria-label={label}
              title={label}
              className={`rounded-xl p-2 transition-colors ${
                view === key ? 'bg-primary-600 text-white' : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              <Icon className="h-4 w-4" />
            </button>
          ))}
        </div>
      </div>

      {archived && !loadError && (
        <p className="mb-4 text-sm text-gray-500">{t('archiveHint', { days: 90 })}</p>
      )}

      {loadError ? (
        <div
          role="alert"
          className="rounded-2xl border border-red-100 bg-red-50 p-6 text-center space-y-3"
        >
          <p className="text-sm text-red-700">{t('errorLoad')}</p>
          <button
            type="button"
            onClick={() => void loadFirstPage()}
            className="px-4 py-2 text-sm font-medium rounded-xl bg-white border border-red-200 text-red-700 hover:bg-red-50"
          >
            {t('retry')}
          </button>
        </div>
      ) : posts.length === 0 && archived ? (
        <EmptyState
          icon={Archive}
          tone="teal"
          title={t('archiveEmpty')}
          hint={t('archiveEmptyHint', { days: 90 })}
        />
      ) : posts.length === 0 ? (
        <EmptyState
          icon={Megaphone}
          tone="amber"
          title={t('emptyTitle')}
          hint={isAdmin ? t('emptyAdmin') : t('emptySpecialist')}
          action={
            <button
              type="button"
              onClick={() => setComposer({ mode: 'create' })}
              className={primaryButtonClass}
            >
              <Plus className="w-4 h-4" aria-hidden="true" /> {t('newPost')}
            </button>
          }
        />
      ) : visiblePosts.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-gray-200 bg-white p-10 text-center">
          <p className="text-sm font-semibold text-gray-900">{t('noResults')}</p>
          <p className="mt-1 text-sm text-gray-500">
            {nextCursor ? t('noResultsMore') : t('noResultsHint')}
          </p>
          {filtering && (
            <button
              type="button"
              onClick={() => {
                setTypeFilter('all')
                setQuery('')
              }}
              className="mt-4 rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              {t('resetFilters')}
            </button>
          )}
        </div>
      ) : view === 'grid' ? (
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4 2xl:grid-cols-5">
          {visiblePosts.map((post) => (
            <li key={post.id}>
              <PostTile
                post={post}
                typeLabel={typeLabel(post)}
                audienceLabel={audienceLabel(post)}
                dateLabel={formatDate(post.createdAt)}
                loadCover={(mediaId) => apiClient.postPhotoUrl(orgId as string, mediaId, 'thumb')}
                openLabel={t('openPost')}
                pinnedLabel={post.pinned ? t('pinned') : null}
                onOpen={() => setOpenId(post.id)}
              />
            </li>
          ))}
        </ul>
      ) : (
        <ul className="mx-auto max-w-3xl space-y-4">
          {visiblePosts.map((post) => (
            <li key={post.id}>{renderCard(post)}</li>
          ))}
        </ul>
      )}

      {nextCursor && !loadError && (
        <div className="mt-6 flex justify-center">
          <button
            type="button"
            onClick={() => void loadMore()}
            disabled={loadingMore}
            className={`${secondaryButtonClass} disabled:opacity-60`}
          >
            {loadingMore && <Loader2 className="w-4 h-4 animate-spin" />}
            {loadingMore ? t('loadingMore') : t('loadMore')}
          </button>
        </div>
      )}

      {composer && (
        <PostComposer
          mode={composer.mode}
          isAdmin={isAdmin}
          groups={groups}
          childList={children}
          orgId={orgId as string}
          post={composer.mode === 'edit' ? composer.post : undefined}
          audienceLabel={composer.mode === 'edit' ? audienceLabel(composer.post) : undefined}
          onClose={() => setComposer(null)}
          onCreate={handleCreate}
          onUpdate={(patch) =>
            composer.mode === 'edit' ? handleUpdate(composer.post, patch) : Promise.resolve()
          }
        />
      )}

      {openPost && (
        <PostDetailModal
          title={openPost.title || typeLabel(openPost)}
          closeLabel={t('closePost')}
          prevLabel={t('prevPost')}
          nextLabel={t('nextPost')}
          position={`${openIndex + 1} / ${visiblePosts.length}`}
          onClose={() => setOpenId(null)}
          onPrev={openIndex > 0 ? () => setOpenId(visiblePosts[openIndex - 1].id) : null}
          onNext={
            openIndex < visiblePosts.length - 1
              ? () => setOpenId(visiblePosts[openIndex + 1].id)
              : null
          }
        >
          {renderCard(openPost)}
        </PostDetailModal>
      )}

      {engagementFor && orgId && (
        <PostEngagementModal
          orgId={orgId}
          postId={engagementFor}
          onClose={() => setEngagementFor(null)}
        />
      )}

      {repliesFor && orgId && (
        <PostRepliesModal
          orgId={orgId}
          postId={repliesFor}
          onClose={() => setRepliesFor(null)}
          onSummary={(replies) =>
            setPosts((cur) => cur.map((p) => (p.id === repliesFor ? { ...p, replies } : p)))
          }
        />
      )}

      <ToastContainer toasts={toasts} />
    </div>
  )
}
