'use client'

import { useEffect, useRef } from 'react'

const BAR = 3 // px
const GAP = 2 // px
const STEP_MS = 70

/**
 * The voice while it is recorded: bars that move in from the right, taller when louder,
 * so the person sees the microphone hears them.
 */
export function VoiceWave({
  analyser,
  frozen,
}: {
  analyser: AnalyserNode | null
  frozen?: boolean
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const levels = useRef<number[]>([])

  useEffect(() => {
    const el = canvas.current
    if (!el) return
    const g = el.getContext('2d')
    if (!g) return
    const samples = analyser ? new Uint8Array(analyser.fftSize) : null
    // a new recording starts from silence
    if (analyser) levels.current = []
    let frame = 0
    let last = 0

    const draw = (now: number) => {
      frame = requestAnimationFrame(draw)
      const ratio = window.devicePixelRatio || 1
      const width = el.clientWidth
      const height = el.clientHeight
      if (el.width !== width * ratio || el.height !== height * ratio) {
        el.width = width * ratio
        el.height = height * ratio
      }
      const room = Math.floor(width / (BAR + GAP))

      if (!frozen && now - last >= STEP_MS) {
        last = now
        let level = 0
        if (analyser && samples) {
          analyser.getByteTimeDomainData(samples)
          let sum = 0
          for (const v of samples) sum += ((v - 128) / 128) ** 2
          // speech sits low on the scale: lift it so a normal voice fills the bar
          level = Math.min(1, Math.sqrt(sum / samples.length) * 4)
        }
        levels.current.push(level)
        if (levels.current.length > room) levels.current.splice(0, levels.current.length - room)
      }

      g.setTransform(ratio, 0, 0, ratio, 0, 0)
      g.clearRect(0, 0, width, height)
      g.fillStyle = frozen ? '#9ca3af' : '#374151'
      const shown = levels.current
      for (let i = 0; i < room; i++) {
        const level = shown[shown.length - room + i] ?? 0
        const h = Math.max(2, level * height)
        const x = i * (BAR + GAP)
        const y = (height - h) / 2
        if (typeof g.roundRect === 'function') {
          g.beginPath()
          g.roundRect(x, y, BAR, h, BAR / 2)
          g.fill()
        } else {
          // Safari before 16 has no roundRect
          g.fillRect(x, y, BAR, h)
        }
      }
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [analyser, frozen])

  return <canvas ref={canvas} aria-hidden="true" className="h-7 w-full min-w-0" />
}
