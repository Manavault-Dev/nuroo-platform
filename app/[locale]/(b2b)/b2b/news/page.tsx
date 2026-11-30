'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import {
  LayoutGrid,
  List,
  Loader2,
  Megaphone,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react'
import { usePageAuth } from '@/lib/b2b/usePageAuth'
import { apiClient } from '@/lib/b2b/api'
import { Analytics } from '@/lib/analytics'
import { useAlert } from '@/components/ui/AlertDialog'
import { ToastContainer } from '@/components/ui/Toast'
import { useToast } from '@/hooks/useToast'
import { PostCard } from '@/components/b2b/news/PostCard'
import { PostDetailModal } from '@/components/b2b/news/PostDetailModal'
import { PostTile } from '@/components/b2b/news/PostTile'
import { PostComposer } from '@/components/b2b/news/PostComposer'
import { PostPhotos } from '@/components/b2b/news/PostPhotos'
import { PhotoConsentsModal } from '@/components/b2b/news/PhotoConsentsModal'
import { EngagementSummary } from '@/components/b2b/news/EngagementSummary'
import { PostEngagementModal } from '@/components/b2b/news/PostEngagementModal'
import { PostRepliesModal } from '@/components/b2b/news/PostRepliesModal'
import {
  filterPosts,
  type AudienceChild,
  type AudienceGroup,
  type CreateOrgPostInput,
  type OrgPost,
  type PostTypeFilter,
} from '@/lib/b2b/orgPosts'

const PAGE_SIZE = 20
const VIEW_KEY = 'nuroo:b2b:news-view'

type View = 'grid' | 'list'

// News for parents: publish to the whole organization (admins), to a group, or
// to one child's family. Specialists see and manage their own posts.
export default function NewsPage() {
  const t = useTranslations('b2b.pages.news')
  const locale = useLocale()
  const { orgId, isAdmin, isLoading: authLoading } = usePageAuth()
  const { confirm } = useAlert()
  const { toasts, show } = useToast()

  const [posts, setPosts] = useState<OrgPost[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [loadError, setLoadError] = useState(false)

  const [groups, setGroups] = useState<AudienceGroup[]>([])
  const [children, setChildren] = useState<AudienceChild[]>([])

  // Many posts a day: a gallery to scan them at a glance, or the list; filter and search.
  const [view, setView] = useState<View>('grid')
  const [typeFilter, setTypeFilter] = useState<PostTypeFilter>('all')
  const [query, setQuery] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  useEffect(() => {
    try {
      if (window.localStorage.getItem(VIEW_KEY) === 'list') setView('list')
    } catch {
      /* storage can be blocked: the gallery is the default */
    }
  }, [])
  const chooseView = (next: View) => {
    setView(next)
    try {
      window.localStorage.setItem(VIEW_KEY, next)
    } catch {
      /* not being able to remember it is fine */
    }
  }

  const [showConsents, setShowConsents] = useState(false)
  const [engagementFor, setEngagementFor] = useState<string | null>(null)
  const [repliesFor, setRepliesFor] = useState<string | null>(null)

  // A notification about a private reply links here as /b2b/news?post=<id>:
  // open that post's conversations, then drop the parameter so closing the
  // window (or reloading) does not bring it back.
  useEffect(() => {
    const postId = new URLSearchParams(window.location.search).get('post')
    if (!postId) return
    setRepliesFor(postId)
    const url = new URL(window.location.href)
    url.searchParams.delete('post')
    window.history.replaceState(window.history.state, '', url.toString())
  }, [])
  // Bumped when consents change, so an open composer re-checks its photos.
  const [consentVersion, setConsentVersion] = useState(0)

  const [composer, setComposer] = useState<
    { mode: 'create' } | { mode: 'edit'; post: OrgPost } | null
  >(null)

  const loadFirstPage = useCallback(async () => {
    if (!orgId) return
    setLoading(true)
    setLoadError(false)
    try {
      const page = await apiClient.listOrgPosts(orgId, { limit: PAGE_SIZE })
      setPosts(page.items)
      setNextCursor(page.nextCursor)
    } catch {
      setLoadError(true)
    } finally {
      setLoading(false)
    }
  }, [orgId])

  useEffect(() => {
    void loadFirstPage()
  }, [loadFirstPage])

  // Pickers and names: a failure here only costs labels and choices, not the page.
  useEffect(() => {
    if (!orgId) return
    let cancelled = false
    void apiClient
      .getGroups(orgId)
      .then((res) => {
        if (cancelled) return
        setGroups(
          (res.groups ?? []).map((g) => ({
            id: g.id,
            name: g.name,
            ownerId: g.ownerId,
            ownerName: g.ownerName,
            parentCount: typeof g.parentCount === 'number' ? g.parentCount : undefined,
          }))
        )
      })
      .catch(() => undefined)
    void apiClient
      .getChildren(orgId)
      .then((list) => {
        if (!cancelled) setChildren(list.map((c) => ({ id: c.id, name: c.name })))
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [orgId])

  const loadMore = async () => {
    if (!orgId || !nextCursor || loadingMore) return
    setLoadingMore(true)
    try {
      const page = await apiClient.listOrgPosts(orgId, { limit: PAGE_SIZE, cursor: nextCursor })
      setPosts((prev) => [...prev, ...page.items])
      setNextCursor(page.nextCursor)
    } catch {
      show(t('errorLoad'), 'error')
    } finally {
      setLoadingMore(false)
    }
  }

  const groupNames = useMemo(() => new Map(groups.map((g) => [g.id, g.name])), [groups])
  const childNames = useMemo(() => new Map(children.map((c) => [c.id, c.name])), [children])

  const audienceLabel = (post: OrgPost): string => {
    const a = post.audience
    if (post.audienceType === 'organization') return t('audienceOrganization')
    if (post.audienceType === 'group') {
      const name = a?.groupId ? groupNames.get(a.groupId) : undefined
      return name ? t('audienceGroupNamed', { name }) : t('audienceGroup')
    }
    const name = a?.childId ? childNames.get(a.childId) : undefined
    return name ? t('audienceChildNamed', { name }) : t('audienceChild')
  }

  const typeLabel = (post: OrgPost) =>
    t(
      post.type === 'child_update'
        ? 'typeChild'
        : post.type === 'activity_update'
          ? 'typeActivity'
          : 'typeAnnouncement'
    )

  const formatDate = (iso: string) =>
    new Intl.DateTimeFormat(locale, {
      day: 'numeric',
      month: 'long',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso))

  const visiblePosts = useMemo(
    () => filterPosts(posts, { type: typeFilter, query }),
    [posts, typeFilter, query]
  )
  const filtering = typeFilter !== 'all' || query.trim() !== ''
  const openIndex = openId ? visiblePosts.findIndex((p) => p.id === openId) : -1
  const openPost = openIndex >= 0 ? visiblePosts[openIndex] : null

  const handleCreate = async (input: CreateOrgPostInput) => {
    if (!orgId) return
    const created = await apiClient.createOrgPost(orgId, input)
    setPosts((prev) => [created, ...prev])
    setComposer(null)
    show(t('toastPublished'), 'success')
    Analytics.orgPostPublished({ postType: created.type, audienceType: created.audienceType })
  }

  const handleUpdate = async (post: OrgPost, patch: { title: string | null; body: string }) => {
    if (!orgId) return
    const updated = await apiClient.updateOrgPost(orgId, post.id, patch)
    setPosts((prev) => prev.map((p) => (p.id === post.id ? { ...p, ...updated } : p)))
    setComposer(null)
    show(t('toastSaved'), 'success')
  }

  const handleDelete = async (post: OrgPost) => {
    if (!orgId) return
    const ok = await confirm(t('confirmDelete'), {
      confirmLabel: t('confirmDeleteLabel'),
      cancelLabel: t('confirmCancel'),
    })
    if (!ok) return
    try {
      await apiClient.deleteOrgPost(orgId, post.id)
      setPosts((prev) => prev.filter((p) => p.id !== post.id))
      setOpenId((current) => (current === post.id ? null : current))
      show(t('toastDeleted'), 'success')
      Analytics.orgPostDeleted()
    } catch (e) {
      show(e instanceof Error && e.message ? e.message : t('errorGeneric'), 'error')
    }
  }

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

  // One post as a full card: the same in the list and in the window opened from the gallery.
  const renderCard = (post: OrgPost) => (
    <PostCard
      type={post.type}
      typeLabel={typeLabel(post)}
      audienceLabel={audienceLabel(post)}
      title={post.title}
      body={post.body}
      photos={
        <PostPhotos
          photos={post.media.map((m) => ({
            key: m.id,
            loadThumb: () => apiClient.postPhotoUrl(orgId as string, m.id, 'thumb'),
            loadFull: () => apiClient.postPhotoUrl(orgId as string, m.id, 'full'),
            ...(m.kind === 'video' ? { video: { duration: m.duration ?? null } } : {}),
          }))}
        />
      }
      engagement={
        <EngagementSummary
          post={post}
          onOpen={() => setEngagementFor(post.id)}
          onOpenReplies={() => setRepliesFor(post.id)}
        />
      }
      authorName={post.authorName}
      dateLabel={formatDate(post.createdAt)}
      editedLabel={post.updatedAt !== post.createdAt ? t('edited') : null}
      actions={
        <>
          <button
            type="button"
            onClick={() => {
              setOpenId(null)
              setComposer({ mode: 'edit', post })
            }}
            aria-label={t('edit')}
            title={t('edit')}
            className="p-2 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-50"
          >
            <Pencil className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => void handleDelete(post)}
            aria-label={t('delete')}
            title={t('delete')}
            className="p-2 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </>
      }
    />
  )

  const chips: Array<{ key: PostTypeFilter; label: string }> = [
    { key: 'all', label: t('filterAll') },
    { key: 'announcement', label: t('typeAnnouncement') },
    { key: 'activity_update', label: t('typeActivity') },
    { key: 'child_update', label: t('typeChild') },
  ]

  return (
    <div className="p-4 sm:p-6 lg:p-8">
      {/* The page title is already in the top bar: no second title here. */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-0 flex-1 basis-60 sm:max-w-sm">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
            aria-hidden="true"
          />
          <input
            type="search"
            id="news-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('searchPlaceholder')}
            aria-label={t('searchPlaceholder')}
            className="w-full rounded-xl border border-gray-200 bg-white py-2.5 pl-10 pr-9 text-sm text-gray-900 placeholder:text-gray-400 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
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
          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowConsents(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-xl border border-gray-200 bg-white text-gray-700 hover:bg-gray-50"
            >
              <ShieldCheck className="w-4 h-4" aria-hidden="true" /> {t('openConsents')}
            </button>
          )}
          <button
            type="button"
            onClick={() => setComposer({ mode: 'create' })}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-xl bg-primary-600 text-white hover:bg-primary-700 shadow-sm"
          >
            <Plus className="w-4 h-4" aria-hidden="true" /> {t('newPost')}
          </button>
        </div>
      </div>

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
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
                typeFilter === chip.key
                  ? 'bg-gray-900 text-white'
                  : 'bg-white text-gray-600 ring-1 ring-gray-200 hover:bg-gray-50'
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>
        <div
          role="group"
          aria-label={t('viewLabel')}
          className="inline-flex shrink-0 rounded-xl bg-white p-0.5 ring-1 ring-gray-200"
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
              className={`rounded-[10px] p-2 transition-colors ${
                view === key ? 'bg-gray-900 text-white' : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              <Icon className="h-4 w-4" />
            </button>
          ))}
        </div>
      </div>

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
      ) : posts.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-gray-200 bg-white p-10 text-center">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-primary-50 flex items-center justify-center mb-4">
            <Megaphone className="w-6 h-6 text-primary-600" aria-hidden="true" />
          </div>
          <h2 className="text-base font-semibold text-gray-900">{t('emptyTitle')}</h2>
          <p className="mt-1 text-sm text-gray-500 max-w-md mx-auto">
            {isAdmin ? t('emptyAdmin') : t('emptySpecialist')}
          </p>
          <button
            type="button"
            onClick={() => setComposer({ mode: 'create' })}
            className="mt-5 inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-xl bg-primary-600 text-white hover:bg-primary-700"
          >
            <Plus className="w-4 h-4" aria-hidden="true" /> {t('newPost')}
          </button>
        </div>
      ) : visiblePosts.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-gray-200 bg-white p-10 text-center">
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
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-xl border border-gray-200 text-gray-700 hover:bg-gray-50 disabled:opacity-60"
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
          onOpenConsents={isAdmin ? () => setShowConsents(true) : undefined}
          consentVersion={consentVersion}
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

      {showConsents && orgId && (
        <PhotoConsentsModal
          orgId={orgId}
          onClose={() => setShowConsents(false)}
          onChanged={() => setConsentVersion((v) => v + 1)}
        />
      )}

      <ToastContainer toasts={toasts} />
    </div>
  )
}
