/**
 * What the browser can tell about a picked video, and a still frame to use as its
 * poster. Done here because the server does not process video (no transcoding).
 */

export interface VideoMeta {
  width: number
  height: number
  duration: number
  /** a JPEG frame, or null when the browser could not decode one */
  poster: Blob | null
}

const POSTER_MAX_EDGE = 960

/** Rejects when the browser cannot play the file at all (e.g. a codec it lacks). */
export function readVideoMeta(file: File): Promise<VideoMeta> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const video = document.createElement('video')
    video.preload = 'metadata'
    video.muted = true
    video.playsInline = true

    const done = (fn: () => void) => {
      video.removeAttribute('src')
      video.load()
      URL.revokeObjectURL(url)
      fn()
    }
    const timeout = setTimeout(() => done(() => reject(new Error('timeout'))), 15000)
    const fail = () => {
      clearTimeout(timeout)
      done(() => reject(new Error('unreadable')))
    }

    video.onerror = fail
    video.onloadedmetadata = () => {
      const duration = Number.isFinite(video.duration) ? video.duration : 0
      // a moment in, not the first (often black) frame
      video.currentTime = Math.min(1, duration / 10)
    }
    video.onseeked = () => {
      const w = video.videoWidth
      const h = video.videoHeight
      const duration = Number.isFinite(video.duration) ? video.duration : 0
      const scale = Math.min(1, POSTER_MAX_EDGE / Math.max(w, h))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(w * scale))
      canvas.height = Math.max(1, Math.round(h * scale))
      canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height)
      canvas.toBlob(
        (poster) => {
          clearTimeout(timeout)
          done(() => resolve({ width: w, height: h, duration, poster }))
        },
        'image/jpeg',
        0.82
      )
    }
    video.src = url
  })
}
