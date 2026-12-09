/**
 * What the browser can tell about a picked video, and a still frame to use as its
 * poster. Done here because the server does not process video (no transcoding).
 *
 * The poster needs care: Chrome on Android does not decode a frame of a video it only
 * loaded metadata for, so drawing it gives a perfectly valid but completely BLACK picture
 * (seen on a Pixel emulator, and in parents' feeds as black tiles). So the frame is taken
 * only once the video has really played a frame, and a frame that came out black is never
 * accepted: the next moment is tried, and without a good one the video goes up without a
 * poster rather than with a black one.
 */

export interface VideoMeta {
  width: number
  height: number
  duration: number
  /** a JPEG frame, or null when the browser could not decode a usable one */
  poster: Blob | null
}

const POSTER_MAX_EDGE = 960
/** Reading the file and finding a frame must not hold the upload for long. */
const READ_TIMEOUT_MS = 20000
const FRAME_WAIT_MS = 2500

/** Where in the video to look for a poster: a moment in (the first frame is often black), then elsewhere. */
export const posterMoments = (duration: number): number[] => {
  const d = Math.max(0, duration)
  const at = (share: number) => Math.min(d * share, Math.max(0, d - 0.1))
  return [Math.min(1, d / 10), at(0.3), at(0.5), at(0.75), 0].map((t) => Math.round(t * 100) / 100)
}

/**
 * True when a picture is (nearly) black or empty: what a canvas gives for a frame that
 * was never decoded. Takes RGBA pixel data.
 */
export function looksBlank(rgba: ArrayLike<number>): boolean {
  let sum = 0
  let brightest = 0
  const pixels = Math.floor(rgba.length / 4)
  if (pixels === 0) return true
  for (let i = 0; i < pixels * 4; i += 4) {
    const luma = 0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2]
    sum += luma
    if (luma > brightest) brightest = luma
  }
  return sum / pixels < 6 && brightest < 40
}

const once = (target: EventTarget, type: string) =>
  new Promise<void>((resolve) => target.addEventListener(type, () => resolve(), { once: true }))

/** Resolves after a frame has been painted (or after a short wait: never hangs). */
function nextFrame(video: HTMLVideoElement): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, FRAME_WAIT_MS)
    const finish = () => {
      clearTimeout(timer)
      resolve()
    }
    // older browsers have no frame callback: a time update is the next best sign of a frame
    const withCallback = video as HTMLVideoElement & {
      requestVideoFrameCallback?: (callback: () => void) => number
    }
    if (withCallback.requestVideoFrameCallback) withCallback.requestVideoFrameCallback(finish)
    else video.addEventListener('timeupdate', finish, { once: true })
  })
}

/** Moves to `time`; never waits forever for the browser to confirm it. */
async function seekTo(video: HTMLVideoElement, time: number): Promise<void> {
  if (Math.abs(video.currentTime - time) <= 0.01) return
  const seeked = once(video, 'seeked')
  video.currentTime = time
  await Promise.race([seeked, new Promise((resolve) => setTimeout(resolve, FRAME_WAIT_MS))])
}

/**
 * Plays just long enough for the browser to decode a real frame. Needed on Android, where a
 * video that has only been seeked is not decoded. False when playback is refused or stalls.
 */
async function playBriefly(video: HTMLVideoElement): Promise<boolean> {
  try {
    const started = await Promise.race([
      video.play().then(() => true),
      new Promise<boolean>((resolve) => setTimeout(() => resolve(false), FRAME_WAIT_MS)),
    ])
    if (started) await nextFrame(video)
    return started
  } catch {
    return false
  } finally {
    video.pause()
  }
}

interface Shot {
  canvas: HTMLCanvasElement
  /** black or empty: the frame was not decoded */
  blank: boolean
}

function snapshot(video: HTMLVideoElement): Shot {
  const w = video.videoWidth
  const h = video.videoHeight
  const scale = Math.min(1, POSTER_MAX_EDGE / Math.max(w, h))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(w * scale))
  canvas.height = Math.max(1, Math.round(h * scale))
  canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height)

  // judge a small copy: enough to tell black from a picture
  const probe = document.createElement('canvas')
  probe.width = 24
  probe.height = 24
  const probeCtx = probe.getContext('2d', { willReadFrequently: true })
  probeCtx?.drawImage(canvas, 0, 0, 24, 24)
  const blank = probeCtx ? looksBlank(probeCtx.getImageData(0, 0, 24, 24).data) : true
  return { canvas, blank }
}

const toJpeg = (canvas: HTMLCanvasElement) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82))

/**
 * A usable picture of the video at `time`, or null. Tries the cheap way first (works on
 * iPhones and desktops); when that gives black, lets the video play a frame (Android).
 */
async function frameAt(video: HTMLVideoElement, time: number): Promise<Blob | null> {
  await seekTo(video, time)
  let shot = snapshot(video)
  if (shot.blank) {
    if (!(await playBriefly(video))) return null
    shot = snapshot(video)
  }
  return shot.blank ? null : toJpeg(shot.canvas)
}

/** Rejects when the browser cannot play the file at all (e.g. a codec it lacks). */
export function readVideoMeta(file: File): Promise<VideoMeta> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const video = document.createElement('video')
    video.preload = 'auto'
    video.muted = true
    video.playsInline = true
    // Kept in the page (out of sight, with a real size): a video that is not part of the
    // page is not decoded on some phones.
    video.style.cssText =
      'position:fixed;left:-10000px;top:0;width:320px;height:180px;opacity:0;pointer-events:none'
    document.body.appendChild(video)

    let finished = false
    let known: { width: number; height: number; duration: number } | null = null
    const cleanup = () => {
      video.pause()
      video.removeAttribute('src')
      video.load()
      video.remove()
      URL.revokeObjectURL(url)
    }
    const finish = (fn: () => void) => {
      if (finished) return
      finished = true
      clearTimeout(timeout)
      cleanup()
      fn()
    }
    // Out of time: still a good video when its length is known, just without a poster.
    const timeout = setTimeout(
      () =>
        finish(() => (known ? resolve({ ...known, poster: null }) : reject(new Error('timeout')))),
      READ_TIMEOUT_MS
    )

    video.onerror = () => finish(() => reject(new Error('unreadable')))
    video.onloadedmetadata = async () => {
      const duration = Number.isFinite(video.duration) ? video.duration : 0
      known = { width: video.videoWidth, height: video.videoHeight, duration }
      let poster: Blob | null = null
      try {
        for (const moment of posterMoments(duration)) {
          if (finished) return
          poster = await frameAt(video, moment)
          if (poster) break
        }
      } catch {
        poster = null
      }
      finish(() => resolve({ ...known!, poster }))
    }
    video.src = url
  })
}
