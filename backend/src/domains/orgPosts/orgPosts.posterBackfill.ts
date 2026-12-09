import { spawn } from 'node:child_process'
import sharp from 'sharp'

/**
 * Posters that were stored as a black picture (a browser that could not decode a frame) and
 * how to make a real one from the video file. Used by scripts/backfillVideoPosters.ts.
 */

/** Same rule as the uploader's browser: nearly black everywhere, and nothing bright. */
const BLACK_MEAN = 6
const BLACK_PEAK = 40

export async function isBlankImage(image: Buffer): Promise<boolean> {
  try {
    const { channels } = await sharp(image).removeAlpha().stats()
    const mean = channels.reduce((sum, c) => sum + c.mean, 0) / channels.length
    const peak = Math.max(...channels.map((c) => c.max))
    return mean < BLACK_MEAN && peak < BLACK_PEAK
  } catch {
    return false // not a picture we can judge: leave it alone
  }
}

/** One frame at `seconds` as a PNG, or null when ffmpeg cannot make it. */
export function frameAt(videoPath: string, seconds: number): Promise<Buffer | null> {
  return new Promise((resolve) => {
    const ff = spawn(
      'ffmpeg',
      [
        '-v',
        'error',
        '-ss',
        String(seconds),
        '-i',
        videoPath,
        '-frames:v',
        '1',
        '-f',
        'image2pipe',
        '-c:v',
        'png',
        '-',
      ],
      { stdio: ['ignore', 'pipe', 'ignore'] }
    )
    const parts: Buffer[] = []
    ff.stdout.on('data', (d: Buffer) => parts.push(d))
    ff.on('error', () => resolve(null))
    ff.on('close', (code) => {
      const out = Buffer.concat(parts)
      resolve(code === 0 && out.length > 0 ? out : null)
    })
  })
}

/** Moments to try, in order: early in the clip, then spread through it, then the very start. */
export function candidateMoments(duration: number | null | undefined): number[] {
  const d = typeof duration === 'number' && duration > 0 ? duration : 10
  const at = (f: number) => Math.round(d * f * 100) / 100
  return [Math.min(1, d / 10), at(0.3), at(0.5), at(0.75), 0].filter(
    (t, i, all) => all.indexOf(t) === i
  )
}

/** The first frame of the video that is not black, or null. */
export async function findGoodFrame(
  videoPath: string,
  duration: number | null | undefined
): Promise<Buffer | null> {
  for (const moment of candidateMoments(duration)) {
    const frame = await frameAt(videoPath, moment)
    if (frame && !(await isBlankImage(frame))) return frame
  }
  return null
}
