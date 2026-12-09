import { spawn } from 'node:child_process'

/**
 * Making a phone video light enough to play on a parent's phone: 720p H.264 at about
 * 3 Mbit/s with the index ("moov") at the front so playback starts at once. A phone
 * original is 11-19 Mbit/s HEVC with the index at the end. Used by
 * scripts/transcodeVideos.ts.
 */

/** Anything above this is a phone original and worth shrinking. */
export const SHRINK_ABOVE_BITS_PER_SECOND = 5_000_000
const MAX_SHORT_EDGE = 720

export interface VideoFacts {
  duration: number
  videoCodec: string | null
  width: number
  height: number
}

export function bitsPerSecond(bytes: number, duration: number): number {
  return duration > 0 ? (bytes * 8) / duration : 0
}

/** Videos stored before this work (or from a phone) that are heavy for mobile data. */
export function needsShrinking(entry: { bytes?: number; duration?: number | null }): boolean {
  const bytes = Number(entry.bytes)
  const duration = Number(entry.duration)
  if (!(bytes > 0) || !(duration > 0)) return false
  return bitsPerSecond(bytes, duration) > SHRINK_ABOVE_BITS_PER_SECOND
}

export function transcodeArgs(input: string, output: string): string[] {
  // The short side goes down to 720 (never up); the long side follows, kept even for H.264.
  const scale = `scale='if(gt(iw,ih),-2,min(${MAX_SHORT_EDGE},iw))':'if(gt(iw,ih),min(${MAX_SHORT_EDGE},ih),-2)'`
  return [
    '-v',
    'error',
    '-y',
    '-i',
    input,
    '-map',
    '0:v:0',
    '-map',
    '0:a:0?',
    '-vf',
    `${scale},format=yuv420p`,
    '-c:v',
    'libx264',
    '-preset',
    'medium',
    '-crf',
    '25',
    '-maxrate',
    '3M',
    '-bufsize',
    '6M',
    '-profile:v',
    'high',
    '-c:a',
    'aac',
    '-b:a',
    '96k',
    '-movflags',
    '+faststart',
    output,
  ]
}

function run(command: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ['ignore', 'pipe', 'pipe'] })
    let out = ''
    let err = ''
    child.stdout.on('data', (d: Buffer) => (out += d))
    child.stderr.on('data', (d: Buffer) => (err += d))
    child.on('error', reject)
    child.on('close', (code) =>
      code === 0
        ? resolve(out)
        : reject(new Error(`${command} failed: ${err.trim().slice(0, 300)}`))
    )
  })
}

export const transcode = (input: string, output: string) =>
  run('ffmpeg', transcodeArgs(input, output)).then(() => undefined)

export async function probe(path: string): Promise<VideoFacts> {
  const json = JSON.parse(
    await run('ffprobe', [
      '-v',
      'error',
      '-print_format',
      'json',
      '-show_streams',
      '-show_format',
      path,
    ])
  ) as {
    streams?: Array<{ codec_type?: string; codec_name?: string; width?: number; height?: number }>
    format?: { duration?: string }
  }
  const video = json.streams?.find((s) => s.codec_type === 'video')
  return {
    duration: Number(json.format?.duration) || 0,
    videoCodec: video?.codec_name ?? null,
    width: video?.width ?? 0,
    height: video?.height ?? 0,
  }
}

/**
 * Is the result safe to put in place of the original: a playable H.264 video of the same
 * length, and not bigger. Anything else leaves the original alone.
 */
export function isGoodResult(
  source: VideoFacts & { bytes: number },
  result: VideoFacts & { bytes: number }
): boolean {
  return (
    result.videoCodec === 'h264' &&
    result.width > 0 &&
    result.height > 0 &&
    source.duration > 0 &&
    Math.abs(result.duration - source.duration) <= Math.max(0.5, source.duration * 0.02) &&
    result.bytes > 0 &&
    result.bytes < source.bytes
  )
}
