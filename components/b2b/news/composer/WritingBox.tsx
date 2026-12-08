'use client'

import { useLayoutEffect, useState } from 'react'
import { Check, Loader2, Mic, RotateCcw, Sparkles, X } from 'lucide-react'
import { apiClient } from '@/lib/b2b/api'
import { BODY_MAX, TITLE_MAX } from '@/lib/b2b/orgPosts'
import type { ComposerCtx } from './usePostComposer'
import { MAX_DICTATION_SECONDS, useDictation } from './useDictation'
import { VoiceWave } from './VoiceWave'

/** the fewest characters worth rewriting (the server asks for the same) */
const MIN_POLISH = 5
/** the length shows only when it starts to matter */
const SHOW_LENGTH_FROM = Math.round(BODY_MAX * 0.8)

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

type PolishError = 'tooShort' | 'tooLong' | 'unavailable' | 'failed'

/**
 * The post's text, written the way people now expect from an AI assistant: type, or press
 * the microphone and speak; then one tap turns rough words into a professional post, with a
 * way back to one's own words. Everything sits inside the one box.
 */
export function WritingBox({ composer }: { composer: ComposerCtx }) {
  const { draft, setDraft, set, orgId, locale, previewType, submitting, bodyRef, t, uid, has } =
    composer

  const dictation = useDictation(orgId, (text) => {
    setDraft((d) => {
      const before = d.body.trimEnd()
      return { ...d, body: before ? `${before} ${text}` : text }
    })
    // the cursor goes to the end of what was just said, ready to go on
    requestAnimationFrame(() => {
      const el = bodyRef.current
      if (!el) return
      el.focus()
      el.setSelectionRange(el.value.length, el.value.length)
      el.scrollTop = el.scrollHeight
    })
  })

  const [polishing, setPolishing] = useState(false)
  const [polishError, setPolishError] = useState<PolishError | null>(null)
  // the person's own words, to go back to, and what the rewrite gave
  const [undo, setUndo] = useState<{
    before: { title: string; body: string }
    after: { title: string; body: string }
  } | null>(null)

  // the box grows with the text, like a chat input, then scrolls
  useLayoutEffect(() => {
    const el = bodyRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(Math.max(el.scrollHeight, 150), 440)}px`
  }, [draft.body, bodyRef])

  const recording = dictation.state === 'recording'
  const transcribing = dictation.state === 'transcribing'
  const busy = submitting || polishing || dictation.state !== 'idle'
  const enough = draft.body.trim().length >= MIN_POLISH
  // going back makes sense only while the rewrite is still untouched
  const canUndo =
    undo !== null && draft.body === undo.after.body && draft.title === undo.after.title
  const invalid = has('bodyRequired') || has('bodyTooLong')

  const polish = async () => {
    setPolishError(null)
    dictation.clearError()
    if (!enough) {
      setPolishError('tooShort')
      return
    }
    // the assistant takes what a post may hold; a longer text is shortened by its author first
    if (draft.body.trim().length > BODY_MAX) {
      setPolishError('tooLong')
      return
    }
    setPolishing(true)
    try {
      const language = locale === 'en' || locale === 'ky' ? locale : 'ru'
      const result = await apiClient.polishPostText(orgId, {
        text: draft.body.trim(),
        // an over-long title is reported by the form itself; the assistant gets what fits
        title: draft.title.trim().slice(0, TITLE_MAX) || null,
        type: previewType,
        language,
      })
      const after = { title: result.title || draft.title, body: result.body }
      setUndo({ before: { title: draft.title, body: draft.body }, after })
      setDraft((d) => ({ ...d, ...after }))
    } catch (e) {
      const code = (e as { code?: string }).code
      setPolishError(
        code === 'AI_UNAVAILABLE' ? 'unavailable' : code === 'TOO_SHORT' ? 'tooShort' : 'failed'
      )
    } finally {
      setPolishing(false)
    }
  }

  const goBack = () => {
    if (!undo) return
    setDraft((d) => ({ ...d, ...undo.before }))
    setUndo(null)
  }

  const error = dictation.error
    ? t(`writing.errors.${dictation.error}`)
    : polishError
      ? t(`writing.errors.${polishError}`, { max: BODY_MAX })
      : null

  const round =
    'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-40'
  const pill =
    'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-40'

  return (
    <div>
      <div
        className={`relative rounded-2xl border bg-white transition-shadow focus-within:ring-2 ${
          invalid
            ? 'border-red-300 focus-within:ring-red-200'
            : 'border-gray-200 focus-within:border-primary-400 focus-within:ring-primary-100'
        }`}
      >
        <textarea
          id={`${uid}-post-body`}
          ref={bodyRef}
          value={draft.body}
          onChange={(e) => set('body', e.target.value)}
          rows={6}
          readOnly={polishing || transcribing}
          placeholder={recording ? t('writing.listening') : t('bodyPlaceholder')}
          aria-invalid={invalid}
          aria-describedby={`${uid}-post-body-help`}
          className="block w-full resize-none overflow-y-auto rounded-t-2xl bg-transparent px-4 pb-2 pt-3.5 text-[15px] leading-relaxed text-gray-900 outline-none placeholder:text-gray-400"
        />

        {polishing && (
          <div
            role="status"
            className="absolute inset-x-0 top-0 bottom-14 flex items-center justify-center rounded-t-2xl bg-white/75 backdrop-blur-[2px]"
          >
            <span className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-primary-700 shadow-sm ring-1 ring-primary-100">
              <Sparkles
                className="h-4 w-4 animate-pulse motion-reduce:animate-none"
                aria-hidden="true"
              />
              {t('writing.polishing')}
            </span>
          </div>
        )}

        {/* the bar inside the box */}
        <div className="flex h-14 items-center gap-2 px-2.5">
          {recording ? (
            <>
              <button
                type="button"
                onClick={dictation.cancel}
                aria-label={t('writing.cancelRecording')}
                title={t('writing.cancelRecording')}
                className={`${round} text-gray-500 hover:bg-gray-100`}
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
              <div className="min-w-0 flex-1">
                <VoiceWave analyser={dictation.analyser} />
              </div>
              <span className="shrink-0 text-sm font-medium tabular-nums text-gray-500">
                {clock(dictation.seconds)}
              </span>
              <button
                type="button"
                onClick={dictation.stop}
                aria-label={t('writing.stop')}
                title={t('writing.stop')}
                className={`${round} bg-gray-900 text-white hover:bg-gray-700`}
              >
                <Check className="h-5 w-5" aria-hidden="true" />
              </button>
            </>
          ) : transcribing ? (
            <>
              <div className="min-w-0 flex-1 px-1.5">
                <VoiceWave analyser={null} frozen />
              </div>
              <span
                role="status"
                className="inline-flex shrink-0 items-center gap-2 pr-1.5 text-sm font-medium text-gray-600"
              >
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                {t('writing.transcribing')}
              </span>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  setPolishError(null)
                  void dictation.start()
                }}
                disabled={busy}
                aria-label={t('writing.dictate')}
                title={t('writing.dictate')}
                className={`${pill} text-gray-700 hover:bg-gray-100`}
              >
                <Mic className="h-[18px] w-[18px]" aria-hidden="true" />
                <span className="hidden sm:inline">{t('writing.dictate')}</span>
              </button>
              <span className="flex-1" />
              {draft.body.length >= SHOW_LENGTH_FROM && (
                <span
                  className={`text-xs tabular-nums ${
                    draft.body.length > BODY_MAX ? 'text-red-600' : 'text-gray-400'
                  }`}
                >
                  {draft.body.length}/{BODY_MAX}
                </span>
              )}
              <button
                type="button"
                onClick={() => void polish()}
                disabled={busy || !enough}
                title={enough ? undefined : t('writing.errors.tooShort')}
                className={`${pill} bg-primary-600 text-white shadow-sm hover:bg-primary-700 disabled:bg-gray-100 disabled:text-gray-500 disabled:shadow-none`}
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                {t('writing.polish')}
              </button>
            </>
          )}
        </div>
      </div>

      <div id={`${uid}-post-body-help`} className="mt-2 space-y-2">
        {recording && (
          <p className="text-xs text-gray-500">
            {t('writing.recordingHint', { max: Math.round(MAX_DICTATION_SECONDS / 60) })}
          </p>
        )}
        {dictation.state === 'idle' && !polishing && !draft.body.trim() && !error && (
          <p className="text-xs text-gray-500">{t('writing.hint')}</p>
        )}

        {canUndo && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-primary-50 px-3 py-2 text-xs text-primary-800"
          >
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              {t('writing.polished')}
            </span>
            <button
              type="button"
              onClick={goBack}
              className="inline-flex items-center gap-1 rounded font-semibold text-primary-700 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              {t('writing.undo')}
            </button>
          </div>
        )}

        {error && (
          <p role="alert" className="text-xs text-red-600">
            {error}
          </p>
        )}
      </div>
    </div>
  )
}
