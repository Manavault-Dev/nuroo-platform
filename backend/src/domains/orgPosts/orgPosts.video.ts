import type { Readable } from 'node:stream'

import { getStorageBucket } from '../../infrastructure/database/firebase.js'

/**
 * Videos in news for parents.
 *
 * Same privacy model as photos: a PRIVATE storage path, no public URLs, every
 * view goes through an endpoint that re-checks who is asking.
 *
 * Uploads come in small chunks (a phone clip is far bigger than one request may be on
 * Cloud Run), are stored as separate objects and joined with a server-side compose
 * once the last one has arrived. The poster frame (a normal photo, processed like
 * every other photo) is made by the uploader's browser.
 *
 * We do not transcode: only MP4 and MOV (H.264 / HEVC) are accepted, which is what
 * phones record and every phone plays.
 */

export const MAX_VIDEOS_PER_POST = 3
export const MAX_VIDEO_BYTES = 200 * 1024 * 1024
export const VIDEO_CHUNK_BYTES = 8 * 1024 * 1024
/** Storage can join at most 32 objects in one step. */
export const MAX_VIDEO_CHUNKS = Math.ceil(MAX_VIDEO_BYTES / VIDEO_CHUNK_BYTES)
/**
 * Cloud Run drops a response with a declared length over 32 MiB ("Response size was too
 * large") and closes the connection. Above this size the length is therefore not declared
 * and the answer is streamed. The answer is never cut short: iPhone's player asks for a
 * range (`bytes=0-` or the whole file) and treats a shorter answer as an error, gives up
 * and shows a spinner for ever (shown with AVPlayer against a server that cut at 16 MiB).
 */
export const MAX_DECLARED_LENGTH_BYTES = 30 * 1024 * 1024

/** Whether an answer of this many bytes may carry a Content-Length (see the constant). */
export const canDeclareLength = (bytes: number): boolean => bytes <= MAX_DECLARED_LENGTH_BYTES
export const MAX_PENDING_VIDEOS = 6
export const MAX_VIDEO_SECONDS = 15 * 60

export const ALLOWED_VIDEO_MIME = new Set(['video/mp4', 'video/quicktime'])

export class UnsupportedVideoError extends Error {
  constructor(message = 'Only MP4 and MOV videos are allowed') {
    super(message)
    this.name = 'UnsupportedVideoError'
  }
}

/** MP4 and MOV start with a box whose type, at byte 4, is "ftyp". */
export function looksLikeMp4OrMov(head: Buffer): boolean {
  return head.length >= 12 && head.subarray(4, 8).toString('latin1') === 'ftyp'
}

export function totalChunksFor(size: number): number {
  return Math.ceil(size / VIDEO_CHUNK_BYTES)
}

export interface ByteRange {
  start: number
  end: number
}

/**
 * The one byte range of a `Range: bytes=…` header, clamped to the file (never shortened
 * otherwise: a player must get what it asked for). Players ask
 * for `bytes=0-`, `bytes=1000-5000` or `bytes=-500`. null = no (usable) range, send all;
 * 'unsatisfiable' = outside the file (answer 416).
 */
export function parseRange(
  header: string | undefined,
  total: number
): ByteRange | 'unsatisfiable' | null {
  if (!header) return null
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim())
  if (!match || (match[1] === '' && match[2] === '')) return null
  let start: number
  let end: number
  if (match[1] === '') {
    // the last N bytes
    const suffix = Number(match[2])
    if (suffix === 0) return 'unsatisfiable'
    start = Math.max(0, total - suffix)
    end = total - 1
  } else {
    start = Number(match[1])
    end = match[2] === '' ? total - 1 : Math.min(Number(match[2]), total - 1)
  }
  if (start >= total || start > end) return 'unsatisfiable'
  return { start, end }
}

export const videoKey = (orgId: string, mediaId: string) => `orgs/${orgId}/posts/${mediaId}/video`

/** The untouched upload, kept next to the shrunk video (see orgPosts.videoShrink.ts). */
export const originalVideoKey = (orgId: string, mediaId: string) =>
  `${videoKey(orgId, mediaId)}.original`

export const chunkKey = (orgId: string, uploadId: string, index: number) =>
  `orgs/${orgId}/uploads/${uploadId}/${index}`

export async function saveChunk(
  orgId: string,
  uploadId: string,
  index: number,
  data: Buffer
): Promise<void> {
  const bucket = await getStorageBucket()
  await bucket.file(chunkKey(orgId, uploadId, index)).save(data, {
    contentType: 'application/octet-stream',
    resumable: false,
  })
}

/** Removes the temporary chunks of an upload. Best effort: never throws. */
export async function deleteChunks(orgId: string, uploadId: string, count: number): Promise<void> {
  try {
    const bucket = await getStorageBucket()
    await Promise.all(
      Array.from({ length: count }, (_, i) =>
        bucket
          .file(chunkKey(orgId, uploadId, i))
          .delete({ ignoreNotFound: true })
          .catch(() => undefined)
      )
    )
  } catch {
    /* leftover temporary objects are harmless and private */
  }
}

/**
 * Joins the chunks into the video and checks it. Returns the stored size.
 * Throws UnsupportedVideoError (and removes what it made) when a chunk is missing,
 * the size is not what was announced, or the content is not an MP4/MOV.
 */
export async function assembleVideo(input: {
  orgId: string
  uploadId: string
  chunks: number
  declaredBytes: number
  mime: string
}): Promise<number> {
  const { orgId, uploadId, chunks, declaredBytes, mime } = input
  const bucket = await getStorageBucket()
  const sources = Array.from({ length: chunks }, (_, i) =>
    bucket.file(chunkKey(orgId, uploadId, i))
  )

  const present = await Promise.all(sources.map((f) => f.exists().then(([e]) => e)))
  if (present.some((e) => !e))
    throw new UnsupportedVideoError('Some parts of the video are missing')

  const destination = bucket.file(videoKey(orgId, uploadId))
  try {
    await bucket.combine(sources, destination)
    await destination.setMetadata({
      contentType: mime,
      cacheControl: 'private, max-age=0',
      contentDisposition: 'inline',
    })

    const [meta] = await destination.getMetadata()
    const bytes = Number(meta.size)
    if (bytes !== declaredBytes || bytes > MAX_VIDEO_BYTES) {
      throw new UnsupportedVideoError('The video size does not match what was announced')
    }

    const head = await readBytes(destination.createReadStream({ start: 0, end: 15 }))
    if (!looksLikeMp4OrMov(head)) throw new UnsupportedVideoError()
    return bytes
  } catch (err) {
    await destination.delete({ ignoreNotFound: true }).catch(() => undefined)
    if (err instanceof UnsupportedVideoError) throw err
    throw new UnsupportedVideoError('The video could not be assembled')
  } finally {
    await deleteChunks(orgId, uploadId, chunks)
  }
}

async function readBytes(stream: Readable): Promise<Buffer> {
  const parts: Buffer[] = []
  for await (const chunk of stream) parts.push(chunk as Buffer)
  return Buffer.concat(parts)
}

/** A readable stream of (a range of) the stored video, or null when it is gone. */
export async function openVideo(
  orgId: string,
  mediaId: string,
  range?: ByteRange
): Promise<Readable | null> {
  const bucket = await getStorageBucket()
  const file = bucket.file(videoKey(orgId, mediaId))
  const [exists] = await file.exists()
  if (!exists) return null
  return file.createReadStream(range ? { start: range.start, end: range.end } : undefined)
}

export async function deleteVideoFile(orgId: string, mediaId: string): Promise<void> {
  try {
    const bucket = await getStorageBucket()
    await Promise.all(
      [videoKey(orgId, mediaId), originalVideoKey(orgId, mediaId)].map((key) =>
        bucket
          .file(key)
          .delete({ ignoreNotFound: true })
          .catch(() => undefined)
      )
    )
  } catch {
    /* the post is already gone for readers */
  }
}
