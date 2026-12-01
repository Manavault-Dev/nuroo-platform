'use client'

import { useState, useEffect } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { MessageCircle, Lock, Globe, Send, Reply } from 'lucide-react'
import { apiClient, type ActivityFeedItem, type ActivityComment } from '@/lib/b2b/api'
import { fmtTimestamp, roleBadge, roleLabel } from '@/components/b2b/activity/feedFormat'

// ── Comment thread ─────────────────────────────────────────────────────────────

export interface CommentThreadProps {
  orgId: string
  childId: string
  feedItem: ActivityFeedItem
  userRole: 'specialist' | 'admin'
}

export function CommentThread({
  orgId,
  childId,
  feedItem,
  userRole: _userRole,
}: CommentThreadProps) {
  const t = useTranslations('b2b.activityFeed')
  const locale = useLocale()
  const feedItemId = feedItem.id
  const isParentConversation = feedItem.type === 'parent_comment'
  // Items fetched directly from conversations have a synthetic id like conv_…
  // They don't exist in the /feed subcollection, so we can't load/post comments on them.
  // Instead, replies go through the conversation endpoint.
  const isSyntheticConvItem = feedItemId.startsWith('conv_')
  const conversationId = feedItem.metadata?.conversationId as string | undefined

  const [comments, setComments] = useState<ActivityComment[]>([])
  const [loading, setLoading] = useState(!isSyntheticConvItem)
  const [replyText, setReplyText] = useState('')
  // Default visibility: parent_visible when replying to a parent, so they see the response
  const [visibility, setVisibility] = useState<'internal' | 'parent_visible'>('parent_visible')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState('')

  useEffect(() => {
    if (isSyntheticConvItem) return // no feed subcollection to query
    apiClient
      .listFeedComments(orgId, childId, feedItemId)
      .then(setComments)
      .catch(() => setComments([]))
      .finally(() => setLoading(false))
  }, [orgId, childId, feedItemId, isSyntheticConvItem])

  const handleSend = async () => {
    if (!replyText.trim()) return
    setSending(true)
    setSendError('')
    try {
      if (isSyntheticConvItem && conversationId) {
        // Reply to a conversation message — write to the conversation so parent sees it
        await apiClient.sendConversationReply(conversationId, replyText.trim())
        // Show the reply optimistically
        setComments((prev) => [
          ...prev,
          {
            id: `local_${Date.now()}`,
            feedItemId,
            authorId: '',
            authorRole: 'specialist',
            authorName: t('you'),
            body: replyText.trim(),
            visibility: 'parent_visible',
            createdAt: new Date().toISOString(),
          },
        ])
      } else {
        const comment = await apiClient.addFeedComment(
          orgId,
          childId,
          feedItemId,
          replyText.trim(),
          visibility
        )
        setComments((prev) => [...prev, comment])
      }
      setReplyText('')
    } catch {
      setSendError(t('sendError'))
    } finally {
      setSending(false)
    }
  }

  if (loading) {
    return (
      <div className="mt-3 pt-3 border-t border-gray-100 pl-4 space-y-2">
        <div className="h-3 bg-gray-100 rounded w-32 animate-pulse" />
      </div>
    )
  }

  const parentComments = comments.filter((c) => c.authorRole === 'parent')
  const hasParentReplies = parentComments.length > 0

  return (
    <div className="mt-3 pt-3 border-t border-gray-100 pl-4 space-y-3">
      {/* Parent replies banner */}
      {hasParentReplies && (
        <div className="flex items-center gap-1.5 mb-1">
          <MessageCircle className="w-3.5 h-3.5 text-blue-500" />
          <span className="text-xs font-semibold text-blue-600">
            {t('parentReplied', { count: parentComments.length })}
          </span>
        </div>
      )}

      {comments.map((c) => {
        const isParent = c.authorRole === 'parent'
        return (
          <div
            key={c.id}
            className={`flex gap-2 text-sm rounded-lg p-2 -mx-2 ${
              isParent ? 'bg-blue-50 border border-blue-100' : ''
            }`}
          >
            {/* Role badge */}
            <span
              className={`text-xs px-1.5 py-0.5 rounded font-medium flex-shrink-0 self-start mt-0.5 ${roleBadge(c.authorRole)}`}
            >
              {roleLabel(c.authorRole, t)}
            </span>
            <div className="flex-1 min-w-0">
              <div className="flex items-baseline gap-1.5 flex-wrap">
                <span className={`font-medium ${isParent ? 'text-blue-900' : 'text-gray-900'}`}>
                  {c.authorName}
                </span>
                <span className="text-xs text-gray-400">
                  {fmtTimestamp(c.createdAt, locale, t('today'), t('yesterday'))}
                </span>
                {c.visibility === 'internal' && (
                  <span className="text-xs bg-amber-50 text-amber-700 border border-amber-200 px-1.5 py-0.5 rounded flex items-center gap-0.5">
                    <Lock className="w-2.5 h-2.5" /> {t('internal')}
                  </span>
                )}
              </div>
              <p className={`mt-0.5 ${isParent ? 'text-blue-800 font-medium' : 'text-gray-700'}`}>
                {c.body}
              </p>
            </div>
          </div>
        )
      })}

      {/* Reply input */}
      <div className="space-y-2">
        {isParentConversation && (
          <p className="text-xs text-blue-600 font-medium flex items-center gap-1">
            <Reply className="w-3.5 h-3.5" />
            {t('replyToParentHint')}
          </p>
        )}
        {sendError && <p className="text-xs text-red-500">{sendError}</p>}
        <div className="flex gap-2 items-end">
          <textarea
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
            placeholder={
              isParentConversation ? t('replyToParentPlaceholder') : t('replyPlaceholder')
            }
            rows={1}
            className="flex-1 px-3 py-1.5 text-sm border border-gray-300 rounded-lg resize-none focus:ring-2 focus:ring-primary-500"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                handleSend()
              }
            }}
          />
          <button
            onClick={() => setVisibility((v) => (v === 'internal' ? 'parent_visible' : 'internal'))}
            className={`p-1.5 rounded-lg border text-xs transition-colors ${
              visibility === 'internal'
                ? 'border-amber-300 bg-amber-50 text-amber-700'
                : 'border-blue-200 bg-blue-50 text-blue-600'
            }`}
            title={visibility === 'internal' ? t('staffOnly') : t('visibleToParent')}
          >
            {visibility === 'internal' ? (
              <Lock className="w-3.5 h-3.5" />
            ) : (
              <Globe className="w-3.5 h-3.5" />
            )}
          </button>
          <button
            onClick={handleSend}
            disabled={!replyText.trim() || sending}
            className="p-1.5 bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-40 transition-colors"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  )
}
