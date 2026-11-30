'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocale, useTranslations } from 'next-intl'
import { ArrowLeft, Loader2, Send, X } from 'lucide-react'
import { apiClient } from '@/lib/b2b/api'
import { Analytics } from '@/lib/analytics'
import { MAX_REPLY_LENGTH, type ReplyMessage, type ReplyThread } from '@/lib/b2b/orgPosts'

interface Props {
  orgId: string
  postId: string
  onClose: () => void
  /** keeps the post card's "Replies · new" label in step */
  onSummary: (summary: { threads: number; unread: number }) => void
}

const summarize = (list: ReplyThread[]) => ({
  threads: list.length,
  unread: list.reduce((n, th) => n + th.unread, 0),
})

/** Private conversations with families about one post: a list, then one conversation. */
export function PostRepliesModal({ orgId, postId, onClose, onSummary }: Props) {
  const t = useTranslations('b2b.pages.news')
  const locale = useLocale()

  const [threads, setThreads] = useState<ReplyThread[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [open, setOpen] = useState<ReplyThread | null>(null)
  const [messages, setMessages] = useState<ReplyMessage[] | null>(null)
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [sendFailed, setSendFailed] = useState(false)
  const endRef = useRef<HTMLDivElement>(null)
  const summaryRef = useRef(onSummary)
  summaryRef.current = onSummary

  const load = useCallback(async () => {
    setFailed(false)
    try {
      const { threads: list } = await apiClient.listReplyThreads(orgId, postId)
      setThreads(list)
      summaryRef.current(summarize(list))
    } catch {
      setFailed(true)
    }
  }, [orgId, postId])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: 'end' })
  }, [messages])

  const openThread = async (thread: ReplyThread) => {
    setOpen(thread)
    setMessages(null)
    setDraft('')
    setSendFailed(false)
    try {
      const { messages: list } = await apiClient.getReplyThread(orgId, postId, thread.parentUid)
      setMessages(list)
      if (thread.unread > 0) {
        await apiClient.markReplyThreadRead(orgId, postId, thread.parentUid)
        const next = (threads ?? []).map((th) =>
          th.parentUid === thread.parentUid ? { ...th, unread: 0 } : th
        )
        setThreads(next)
        summaryRef.current(summarize(next))
      }
    } catch {
      setMessages([])
      setSendFailed(true)
    }
  }

  const send = async () => {
    const body = draft.trim()
    if (!open || !body || sending) return
    setSending(true)
    setSendFailed(false)
    try {
      const sent = await apiClient.sendReply(orgId, postId, open.parentUid, body)
      setMessages((cur) => [...(cur ?? []), sent])
      setDraft('')
      Analytics.orgPostReplied()
    } catch {
      setSendFailed(true)
    } finally {
      setSending(false)
    }
  }

  const when = (iso: string) =>
    new Intl.DateTimeFormat(locale, {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso))

  const back = () => {
    setOpen(null)
    setMessages(null)
    void load()
  }

  return createPortal(
    <div className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center sm:p-4">
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="replies-title"
        className="relative w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl h-[85vh] sm:h-[36rem] flex flex-col"
      >
        <div className="flex items-center gap-2 px-4 pt-4 pb-3 border-b border-gray-100">
          {open && (
            <button
              type="button"
              onClick={back}
              aria-label={t('repliesBack')}
              className="p-2 rounded-lg text-gray-500 hover:text-gray-800 hover:bg-gray-50"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}
          <h2
            id="replies-title"
            className="flex-1 min-w-0 truncate px-2 text-lg font-semibold text-gray-900"
          >
            {open ? open.name : t('repliesTitle')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('close')}
            className="p-2 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!open && (
          <div className="flex-1 overflow-y-auto px-4 py-3">
            {!threads && !failed && (
              <div className="flex justify-center py-8">
                <Loader2 className="w-5 h-5 animate-spin text-gray-400" aria-label={t('loading')} />
              </div>
            )}
            {failed && (
              <div role="alert" className="rounded-xl bg-red-50 p-4 text-center">
                <p className="text-sm text-red-700">{t('repliesLoadFailed')}</p>
                <button
                  type="button"
                  onClick={() => void load()}
                  className="mt-2 px-3 py-1.5 text-sm font-medium rounded-lg bg-white border border-red-200 text-red-700 hover:bg-red-50"
                >
                  {t('retry')}
                </button>
              </div>
            )}
            {threads && threads.length === 0 && (
              <p className="py-10 text-center text-sm text-gray-500">{t('repliesEmpty')}</p>
            )}
            {threads && threads.length > 0 && (
              <ul className="divide-y divide-gray-100">
                {threads.map((th) => (
                  <li key={th.parentUid}>
                    <button
                      type="button"
                      onClick={() => void openThread(th)}
                      className="flex w-full items-center justify-between gap-3 px-1 py-3 text-left rounded-lg hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-gray-900">
                          {th.name}
                        </span>
                        <span className="block text-xs text-gray-500 tabular-nums">
                          {when(th.lastAt)} ·{' '}
                          {th.lastFrom === 'parent' ? t('repliesWaiting') : t('repliesAnswered')}
                        </span>
                      </span>
                      {th.unread > 0 && (
                        <span
                          className="shrink-0 min-w-[1.5rem] rounded-full bg-primary-600 px-2 py-0.5 text-center text-xs font-semibold text-white tabular-nums"
                          aria-label={t('repliesUnreadCount', { count: th.unread })}
                        >
                          {th.unread}
                        </span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {open && (
          <>
            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-2.5">
              {!messages && (
                <div className="flex justify-center py-8">
                  <Loader2
                    className="w-5 h-5 animate-spin text-gray-400"
                    aria-label={t('loading')}
                  />
                </div>
              )}
              {messages?.map((m) => {
                const mine = m.from === 'staff'
                return (
                  <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-sm ${
                        mine
                          ? 'bg-primary-600 text-white rounded-br-md'
                          : 'bg-gray-100 text-gray-900 rounded-bl-md'
                      }`}
                    >
                      {mine && (
                        <p className="mb-0.5 text-[11px] font-medium text-white/80">
                          {m.authorName}
                        </p>
                      )}
                      <p className="whitespace-pre-wrap break-words">{m.body}</p>
                      <p
                        className={`mt-1 text-[11px] tabular-nums ${
                          mine ? 'text-white/70' : 'text-gray-400'
                        }`}
                      >
                        {when(m.createdAt)}
                      </p>
                    </div>
                  </div>
                )
              })}
              <div ref={endRef} />
            </div>

            <div className="border-t border-gray-100 px-4 py-3">
              {sendFailed && (
                <p role="alert" className="mb-2 text-xs text-red-600">
                  {t('repliesSendFailed')}
                </p>
              )}
              <div className="flex items-end gap-2">
                <label htmlFor="reply-draft" className="sr-only">
                  {t('repliesPlaceholder')}
                </label>
                <textarea
                  id="reply-draft"
                  value={draft}
                  maxLength={MAX_REPLY_LENGTH}
                  rows={2}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void send()
                  }}
                  placeholder={t('repliesPlaceholder')}
                  className="flex-1 resize-none rounded-xl border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                />
                <button
                  type="button"
                  onClick={() => void send()}
                  disabled={sending || !draft.trim()}
                  aria-label={t('repliesSend')}
                  className="p-2.5 rounded-xl bg-primary-600 text-white hover:bg-primary-700 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {sending ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <Send className="w-5 h-5" />
                  )}
                </button>
              </div>
              <p className="mt-1.5 text-[11px] text-gray-400">{t('repliesPrivateHint')}</p>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body
  )
}
