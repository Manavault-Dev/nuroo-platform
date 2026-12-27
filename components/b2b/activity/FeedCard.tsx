'use client'

import { useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { MessageCircle, Lock, Edit2, Trash2, ChevronDown, ChevronUp } from 'lucide-react'
import { apiClient, type ActivityFeedItem } from '@/lib/b2b/api'
import { fmtTimestamp, roleBadge, roleLabel, typeIcon } from '@/components/b2b/activity/feedFormat'
import { CommentThread } from '@/components/b2b/activity/CommentThread'
import { useAlert } from '@/components/ui/AlertDialog'

// ── Feed card ─────────────────────────────────────────────────────────────────

export interface FeedCardProps {
  item: ActivityFeedItem
  orgId: string
  childId: string
  userRole: 'specialist' | 'admin'
  onEdited: (updated: ActivityFeedItem) => void
  onDeleted: (id: string) => void
}

export function FeedCard({ item, orgId, childId, userRole, onEdited, onDeleted }: FeedCardProps) {
  const t = useTranslations('b2b.activityFeed')
  const locale = useLocale()
  const isParentMessage = item.type === 'parent_comment' || item.authorRole === 'parent'

  // Auto-expand for parent messages and items with parent replies
  const [threadOpen, setThreadOpen] = useState(isParentMessage || (item.hasParentComment ?? false))
  const [editing, setEditing] = useState(false)
  const [editBody, setEditBody] = useState(item.body)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const { confirm } = useAlert()
  const { icon, color } = typeIcon(item.type)

  const commentCount = item.commentCount ?? 0

  const handleSaveEdit = async () => {
    if (!editBody.trim() || editBody === item.body) {
      setEditing(false)
      return
    }
    setSaving(true)
    try {
      const updated = await apiClient.updateActivityFeedItem(orgId, childId, item.id, {
        body: editBody.trim(),
      })
      onEdited(updated)
      setEditing(false)
    } catch {
      // noop
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!(await confirm(t('deleteConfirm')))) return
    setDeleting(true)
    try {
      await apiClient.deleteActivityFeedItem(orgId, childId, item.id)
      onDeleted(item.id)
    } catch {
      setDeleting(false)
    }
  }

  // Card border: blue for parent messages, amber for internal, gray default
  const cardBorder = isParentMessage
    ? 'border-l-4 border-l-blue-400 border-blue-100'
    : item.visibility === 'internal'
      ? 'border-amber-200'
      : 'border-gray-100'

  return (
    <div
      className={`bg-white border rounded-xl p-4 shadow-sm transition-opacity ${
        deleting ? 'opacity-40' : ''
      } ${cardBorder}`}
    >
      <div className="flex items-start gap-3">
        <div className={`mt-0.5 flex-shrink-0 ${color}`}>{icon}</div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className={`text-sm font-semibold ${isParentMessage ? 'text-blue-900' : 'text-gray-900'}`}
              >
                {item.authorName}
              </span>
              <span
                className={`text-xs px-1.5 py-0.5 rounded font-medium ${roleBadge(item.authorRole)}`}
              >
                {roleLabel(item.authorRole, t)}
              </span>
              {item.visibility === 'internal' && (
                <span className="flex items-center gap-0.5 text-xs bg-amber-50 text-amber-700 border border-amber-200 px-1.5 py-0.5 rounded">
                  <Lock className="w-2.5 h-2.5" /> {t('internal')}
                </span>
              )}
              {/* Parent replied badge */}
              {!isParentMessage && (item.hasParentComment ?? false) && (
                <span className="flex items-center gap-0.5 text-xs bg-blue-50 text-blue-700 border border-blue-200 px-1.5 py-0.5 rounded">
                  <MessageCircle className="w-2.5 h-2.5" /> {t('parentRepliedBadge')}
                </span>
              )}
            </div>
            <span className="text-xs text-gray-400 flex-shrink-0">
              {fmtTimestamp(item.createdAt, locale, t('today'), t('yesterday'))}
            </span>
          </div>

          {item.title && (
            <p
              className={`text-sm font-medium mt-1 ${isParentMessage ? 'text-blue-800' : 'text-gray-800'}`}
            >
              {item.title}
            </p>
          )}

          {editing ? (
            <div className="mt-2 space-y-2">
              <textarea
                value={editBody}
                onChange={(e) => setEditBody(e.target.value)}
                rows={3}
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg resize-none focus:ring-2 focus:ring-primary-500"
              />
              <div className="flex gap-2">
                <button
                  onClick={handleSaveEdit}
                  disabled={saving}
                  className="px-3 py-1.5 text-xs bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50"
                >
                  {saving ? t('saving') : t('save')}
                </button>
                <button
                  onClick={() => {
                    setEditing(false)
                    setEditBody(item.body)
                  }}
                  className="px-3 py-1.5 text-xs border border-gray-300 rounded-lg hover:bg-gray-50"
                >
                  {t('cancel')}
                </button>
              </div>
            </div>
          ) : (
            <p
              className={`text-sm mt-1.5 whitespace-pre-wrap ${isParentMessage ? 'text-blue-800 font-medium' : 'text-gray-700'}`}
            >
              {item.body}
            </p>
          )}

          {/* Action bar */}
          <div className="flex items-center gap-3 mt-3">
            <button
              onClick={() => setThreadOpen((o) => !o)}
              className={`flex items-center gap-1 text-xs transition-colors ${
                isParentMessage || (item.hasParentComment ?? false)
                  ? 'text-blue-600 hover:text-blue-700 font-medium'
                  : 'text-gray-500 hover:text-primary-600'
              }`}
            >
              <MessageCircle className="w-3.5 h-3.5" />
              {threadOpen ? t('hide') : isParentMessage ? t('reply') : t('reply')}
              {commentCount > 0 && (
                <span
                  className={`text-xs font-bold px-1.5 py-0.5 rounded-full ml-0.5 ${
                    (item.hasParentComment ?? false)
                      ? 'bg-blue-100 text-blue-700'
                      : 'bg-gray-100 text-gray-600'
                  }`}
                >
                  {commentCount}
                </span>
              )}
              {threadOpen ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </button>

            {(item.authorRole === 'specialist' ||
              item.authorRole === 'admin' ||
              item.authorRole === 'org_admin') &&
              !editing && (
                <>
                  <button
                    onClick={() => setEditing(true)}
                    className="flex items-center gap-1 text-xs text-gray-400 hover:text-primary-600 transition-colors"
                  >
                    <Edit2 className="w-3.5 h-3.5" /> {t('edit')}
                  </button>
                  <button
                    onClick={handleDelete}
                    disabled={deleting}
                    className="flex items-center gap-1 text-xs text-gray-400 hover:text-red-500 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> {t('delete')}
                  </button>
                </>
              )}
          </div>

          {threadOpen && (
            <CommentThread orgId={orgId} childId={childId} feedItem={item} userRole={userRole} />
          )}
        </div>
      </div>
    </div>
  )
}
