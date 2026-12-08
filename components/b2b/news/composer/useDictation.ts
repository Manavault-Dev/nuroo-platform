'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { apiClient } from '@/lib/b2b/api'

/** One spoken note is enough for a post; past this the recording stops by itself. */
export const MAX_DICTATION_SECONDS = 180

export type DictationState = 'idle' | 'recording' | 'transcribing'
export type DictationError =
  | 'micUnsupported'
  | 'micDenied'
  | 'noMic'
  | 'micBusy'
  | 'nothingHeard'
  | 'unavailable'
  | 'failed'

/** Formats the browser can record, best first (Safari records only mp4). */
const FORMATS = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']

function pickFormat(): string | undefined {
  if (typeof MediaRecorder === 'undefined' || !MediaRecorder.isTypeSupported) return undefined
  return FORMATS.find((f) => MediaRecorder.isTypeSupported(f))
}

export const canDictate = () =>
  typeof window !== 'undefined' &&
  typeof MediaRecorder !== 'undefined' &&
  !!navigator.mediaDevices?.getUserMedia

/**
 * Record a spoken note and get it back as text. The recording is sent once to be
 * turned into text and is not kept anywhere.
 */
export function useDictation(orgId: string, onText: (text: string) => void) {
  const [state, setState] = useState<DictationState>('idle')
  const [seconds, setSeconds] = useState(0)
  const [error, setError] = useState<DictationError | null>(null)
  // the live sound level, for the wave drawn while recording
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null)

  const recorder = useRef<MediaRecorder | null>(null)
  const stream = useRef<MediaStream | null>(null)
  const chunks = useRef<Blob[]>([])
  const timer = useRef<ReturnType<typeof setInterval> | null>(null)
  const audioCtx = useRef<AudioContext | null>(null)
  // a cancelled recording is thrown away instead of being sent
  const cancelled = useRef(false)
  const alive = useRef(true)
  // set from the first tap until the recording ends: a second tap must not start another one
  const active = useRef(false)
  const onTextRef = useRef(onText)
  onTextRef.current = onText

  const release = useCallback(() => {
    if (timer.current) clearInterval(timer.current)
    timer.current = null
    stream.current?.getTracks().forEach((track) => track.stop())
    stream.current = null
    active.current = false
    void audioCtx.current?.close().catch(() => undefined)
    audioCtx.current = null
    if (alive.current) setAnalyser(null)
  }, [])

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      cancelled.current = true
      if (recorder.current?.state === 'recording') recorder.current.stop()
      release()
    }
  }, [release])

  const send = useCallback(
    async (audio: Blob) => {
      setState('transcribing')
      try {
        const { text } = await apiClient.transcribePostNote(orgId, audio)
        if (alive.current) onTextRef.current(text)
      } catch (e) {
        const code = (e as { code?: string }).code
        if (alive.current)
          setError(
            code === 'NOTHING_HEARD'
              ? 'nothingHeard'
              : code === 'AI_UNAVAILABLE'
                ? 'unavailable'
                : 'failed'
          )
      } finally {
        if (alive.current) setState('idle')
      }
    },
    [orgId]
  )

  const stop = useCallback(() => {
    if (recorder.current?.state === 'recording') recorder.current.stop()
  }, [])

  const cancel = useCallback(() => {
    cancelled.current = true
    stop()
  }, [stop])

  const start = useCallback(async () => {
    // a double tap while the browser asks for the microphone would start a second recording
    // and leave the first microphone on
    if (active.current) return
    setError(null)
    if (!canDictate()) {
      setError('micUnsupported')
      return
    }
    active.current = true
    let mic: MediaStream
    try {
      mic = await navigator.mediaDevices.getUserMedia({ audio: true })
    } catch (e) {
      active.current = false
      const name = (e as { name?: string }).name
      setError(
        name === 'NotFoundError' || name === 'OverconstrainedError'
          ? 'noMic'
          : name === 'NotReadableError' || name === 'AbortError'
            ? 'micBusy'
            : 'micDenied'
      )
      return
    }
    if (!alive.current) {
      active.current = false
      mic.getTracks().forEach((track) => track.stop())
      return
    }

    const format = pickFormat()
    let rec: MediaRecorder
    try {
      rec = format ? new MediaRecorder(mic, { mimeType: format }) : new MediaRecorder(mic)
    } catch {
      active.current = false
      mic.getTracks().forEach((track) => track.stop())
      setError('micUnsupported')
      return
    }
    stream.current = mic
    recorder.current = rec
    chunks.current = []
    cancelled.current = false

    rec.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.current.push(event.data)
    }
    rec.onstop = () => {
      release()
      const audio = new Blob(chunks.current, { type: rec.mimeType || format || 'audio/webm' })
      chunks.current = []
      if (cancelled.current || audio.size === 0) {
        if (alive.current) setState('idle')
        return
      }
      void send(audio)
    }

    try {
      const ctx = new AudioContext()
      const node = ctx.createAnalyser()
      node.fftSize = 1024
      ctx.createMediaStreamSource(mic).connect(node)
      audioCtx.current = ctx
      setAnalyser(node)
    } catch {
      // no wave on this browser; recording still works
    }

    rec.start()
    setSeconds(0)
    setState('recording')
    const startedAt = Date.now()
    timer.current = setInterval(() => {
      const passed = Math.floor((Date.now() - startedAt) / 1000)
      setSeconds(passed)
      if (passed >= MAX_DICTATION_SECONDS) stop()
    }, 250)
  }, [release, send, stop])

  return {
    state,
    seconds,
    error,
    analyser,
    start,
    stop,
    cancel,
    clearError: () => setError(null),
  }
}
