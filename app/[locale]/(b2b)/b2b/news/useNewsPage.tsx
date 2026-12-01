'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { Pencil, Trash2 } from 'lucide-react'
import { usePageAuth } from '@/lib/b2b/usePageAuth'
import { useOpenFromQuery } from '@/lib/b2b/useOpenFromQuery'
import { apiClient } from '@/lib/b2b/api'
import { Analytics } from '@/lib/analytics'
import { useAlert } from '@/components/ui/AlertDialog'
import { useToast } from '@/hooks/useToast'
import { PostCard } from '@/components/b2b/news/PostCard'
import { PostPhotos } from '@/components/b2b/news/PostPhotos'
import { EngagementSummary } from '@/components/b2b/news/EngagementSummary'
import {
  filterPosts,
  type AudienceChild,
  type AudienceGroup,
  type CreateOrgPostInput,
  type OrgPost,
  type PostTypeFilter,
} from '@/lib/b2b/orgPosts'
import { PAGE_SIZE, VIEW_KEY, View } from './newsHelpers'

export function useNewsPage() {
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

  // The dashboard's "New post" lands here with the form already open.
  useOpenFromQuery('new', () => setComposer({ mode: 'create' }))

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

  return {
    t,
    locale,
    orgId,
    isAdmin,
    authLoading,
    confirm,
    toasts,
    show,
    posts,
    setPosts,
    nextCursor,
    setNextCursor,
    loading,
    setLoading,
    loadingMore,
    setLoadingMore,
    loadError,
    setLoadError,
    groups,
    setGroups,
    children,
    setChildren,
    view,
    setView,
    typeFilter,
    setTypeFilter,
    query,
    setQuery,
    openId,
    setOpenId,
    chooseView,
    showConsents,
    setShowConsents,
    engagementFor,
    setEngagementFor,
    repliesFor,
    setRepliesFor,
    consentVersion,
    setConsentVersion,
    composer,
    setComposer,
    loadFirstPage,
    loadMore,
    groupNames,
    childNames,
    audienceLabel,
    typeLabel,
    formatDate,
    visiblePosts,
    filtering,
    openIndex,
    openPost,
    handleCreate,
    handleUpdate,
    handleDelete,
    renderCard,
    chips,
  }
}

export type NewsCtx = ReturnType<typeof useNewsPage>
