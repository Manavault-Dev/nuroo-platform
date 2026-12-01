'use client'

import { useEffect, useRef, useState } from 'react'
import { coverCrop } from '@/lib/b2b/imageFit'

/**
 * Shows a picture the person has just chosen, before it is uploaded.
 *
 * The picture is drawn onto a canvas straight from the file. No address is made and nothing is
 * put into an <img src>, so there is no way for the chosen file to be read as a page.
 * It fills its box edge to edge like object-fit: cover.
 */
export function ImageFilePreview({
  file,
  label,
  failedText,
}: {
  file: File
  /** read out by screen readers */
  label: string
  /** shown when the browser cannot read this picture (some phone formats) */
  failedText: string
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    let cancelled = false
    let bitmap: ImageBitmap | null = null

    const draw = () => {
      if (!bitmap) return
      const dpr = window.devicePixelRatio || 1
      const boxW = Math.max(1, Math.round(canvas.clientWidth * dpr))
      const boxH = Math.max(1, Math.round(canvas.clientHeight * dpr))
      canvas.width = boxW
      canvas.height = boxH
      const crop = coverCrop(bitmap.width, bitmap.height, boxW, boxH)
      canvas
        .getContext('2d')
        ?.drawImage(bitmap, crop.x, crop.y, crop.width, crop.height, 0, 0, boxW, boxH)
    }

    setFailed(false)
    createImageBitmap(file)
      .then((made) => {
        if (cancelled) {
          made.close()
          return
        }
        bitmap = made
        draw()
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })

    const observer = new ResizeObserver(draw)
    observer.observe(canvas)

    return () => {
      cancelled = true
      observer.disconnect()
      bitmap?.close()
    }
  }, [file])

  if (failed) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-gray-50 px-4 text-center text-sm text-gray-500">
        {failedText}
      </div>
    )
  }
  return <canvas ref={canvasRef} role="img" aria-label={label} className="h-full w-full" />
}
