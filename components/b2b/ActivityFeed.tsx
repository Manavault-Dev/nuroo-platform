'use client'

import { useState, useEffect, useCallback, useMemo } from 'react'
import { useTranslations } from 'next-intl'
import { Lock, Globe, Send, Plus } from 'lucide-react'
import { apiClient, type ActivityFeedItem } from '@/lib/b2b/api'
import { EmptyState, SkeletonCard } from '@/components/b2b/activity/FeedParts'
import { FeedCard } from '@/components/b2b/activity/FeedCard'

interface ActivityFeedProps {
  orgId: string
  childId: string
  userRole: 'specialist' | 'admin'
}

type FilterType =
  | 'all'
  | 'specialist_note'
  | 'assignment'
  | 'progress_update'
  | 'parent_comment'
  | 'internal'

// ── Filter list ────────────────────────────────────────────────────────────────

const FILTERS: { id: FilterType; labelKey: string }[] = [
  { id: 'all', labelKey: 'filterAll' },
  { id: 'specialist_note', labelKey: 'filterNotes' },
  { id: 'assignment', labelKey: 'filterAssignments' },
  { id: 'progress_update', labelKey: 'filterProgress' },
  { id: 'parent_comment', labelKey: 'filterParentReplies' },
  { id: 'internal', labelKey: 'filterInternal' },
]

function matchesFilter(item: ActivityFeedItem, filter: FilterType): boolean {
  if (filter === 'all') return true
  if (filter === 'internal') return item.visibility === 'internal'
  if (filter === 'assignment')
    return (
      item.type === 'assignment_created' ||
      item.type === 'assignment_completed' ||
      item.type === 'assignment_reviewed'
    )
  if (filter === 'parent_comment')
    return item.type === 'parent_comment' || item.authorRole === 'parent'
  return item.type === filter
}

function isParentActivity(item: ActivityFeedItem): boolean {
  return item.type === 'parent_comment' || item.authorRole === 'parent'
}

// ── Main component ─────────────────────────────────────────────────────────────

export function ActivityFeed({ orgId, childId, userRole }: ActivityFeedProps) {
  const t = useTranslations('b2b.activityFeed')
  const [items, setItems] = useState<ActivityFeedItem[]>([])
  const [loading, setLoading] = useState(true)
  const [activeFilter, setActiveFilter] = useState<FilterType>('all')
  const [showForm, setShowForm] = useState(false)
  const [noteBody, setNoteBody] = useState('')
  const [visibility, setVisibility] = useState<'internal' | 'parent_visible'>('parent_visible')
  const [posting, setPosting] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const data = await apiClient.listActivityFeed(orgId, childId)
      setItems(data)
    } catch {
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [orgId, childId])

  useEffect(() => {
    load()
  }, [load])

  const handlePost = async () => {
    if (!noteBody.trim()) return
    setPosting(true)
    try {
      const item = await apiClient.createActivityFeedItem(orgId, childId, {
        type: 'specialist_note',
        body: noteBody.trim(),
        visibility,
      })
      setItems((prev) => [item, ...prev])
      setNoteBody('')
      setShowForm(false)
    } catch {
      // noop
    } finally {
      setPosting(false)
    }
  }

  const handleEdited = (updated: ActivityFeedItem) => {
    setItems((prev) => prev.map((x) => (x.id === updated.id ? updated : x)))
  }

  const handleDeleted = (id: string) => {
    setItems((prev) => prev.filter((x) => x.id !== id))
  }

  const filtered = items.filter((x) => matchesFilter(x, activeFilter))
  const unreadParentIds = useMemo(
    () =>
      items
        .filter(
          (x) => isParentActivity(x) && (x.unreadBy?.length ?? 0) > 0 && !x.id.startsWith('conv_')
        )
        .map((x) => x.id),
    [items]
  )
  const unreadParentCount = unreadParentIds.length
  const unreadParentKey = unreadParentIds.join('|')

  useEffect(() => {
    if (activeFilter !== 'parent_comment' || unreadParentIds.length === 0) return

    const ids = [...unreadParentIds]
    apiClient
      .markActivityFeedRead(orgId, childId, ids)
      .then(() => {
        setItems((prev) =>
          prev.map((item) => (ids.includes(item.id) ? { ...item, unreadBy: [] } : item))
        )
      })
      .catch(() => undefined)
  }, [activeFilter, childId, orgId, unreadParentIds, unreadParentKey])

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="flex flex-wrap gap-2 flex-1">
          {FILTERS.map((f) => {
            const isParentFilter = f.id === 'parent_comment'
            return (
              <button
                key={f.id}
                onClick={() => setActiveFilter(f.id)}
                className={`relative px-3 py-1 text-xs rounded-full border font-medium transition-colors ${
                  activeFilter === f.id
                    ? 'bg-primary-600 text-white border-primary-600'
                    : 'bg-white text-gray-600 border-gray-200 hover:border-primary-300 hover:text-primary-600'
                }`}
              >
                {t(f.labelKey)}
                {isParentFilter && unreadParentCount > 0 && (
                  <span
                    className={`ml-1 text-xs font-bold px-1 py-0.5 rounded-full ${
                      activeFilter === f.id
                        ? 'bg-white text-primary-600'
                        : 'bg-blue-100 text-blue-700'
                    }`}
                  >
                    {unreadParentCount}
                  </span>
                )}
                {isParentFilter && unreadParentCount > 0 && activeFilter !== f.id && (
                  <span className="absolute -top-1 -right-1 w-2 h-2 bg-blue-500 rounded-full" />
                )}
              </button>
            )
          })}
        </div>
        <button
          onClick={() => setShowForm((o) => !o)}
          className="flex items-center gap-1.5 px-4 py-2 text-sm bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors flex-shrink-0"
        >
          <Plus className="w-4 h-4" /> {t('addNote')}
        </button>
      </div>

      {/* Add note form */}
      {showForm && (
        <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 space-y-3">
          <h3 className="text-sm font-semibold text-gray-800">{t('newNote')}</h3>
          <textarea
            value={noteBody}
            onChange={(e) => setNoteBody(e.target.value)}
            placeholder={t('notePlaceholder')}
            rows={4}
            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg resize-none focus:ring-2 focus:ring-primary-500"
          />
          <div className="flex items-center justify-between gap-3">
            <button
              onClick={() =>
                setVisibility((v) => (v === 'internal' ? 'parent_visible' : 'internal'))
              }
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg border transition-colors ${
                visibility === 'internal'
                  ? 'border-amber-300 bg-amber-50 text-amber-700'
                  : 'border-blue-200 bg-blue-50 text-blue-700 hover:border-blue-300'
              }`}
            >
              {visibility === 'internal' ? (
                <>
                  <Lock className="w-3.5 h-3.5" /> {t('staffOnly')}
                </>
              ) : (
                <>
                  <Globe className="w-3.5 h-3.5" /> {t('visibleToParent')}
                </>
              )}
            </button>
            <div className="flex gap-2">
              <button
                onClick={() => {
                  setShowForm(false)
                  setNoteBody('')
                }}
                className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
              >
                {t('cancel')}
              </button>
              <button
                onClick={handlePost}
                disabled={!noteBody.trim() || posting}
                className="flex items-center gap-1.5 px-4 py-1.5 text-sm bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50 transition-colors"
              >
                <Send className="w-3.5 h-3.5" />
                {posting ? t('posting') : t('publish')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Feed list */}
      {loading ? (
        <div className="space-y-3">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState onAddNote={() => setShowForm(true)} />
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => (
            <FeedCard
              key={item.id}
              item={item}
              orgId={orgId}
              childId={childId}
              userRole={userRole}
              onEdited={handleEdited}
              onDeleted={handleDeleted}
            />
          ))}
        </div>
      )}
    </div>
  )
}
