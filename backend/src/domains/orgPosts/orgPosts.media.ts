import { randomUUID } from 'node:crypto'
import type { Readable } from 'node:stream'
import sharp from 'sharp'

import { getStorageBucket } from '../../infrastructure/database/firebase.js'
import { originalVideoKey, videoKey } from './orgPosts.video.js'

/**
 * Photos in news for parents.
 *
 * Files live in a PRIVATE storage path and are never given out as public URLs:
 * every view goes through an authorized endpoint that re-checks who is asking.
 * Every upload is decoded and re-encoded, which (a) rejects anything that is not
 * really a JPEG/PNG/WebP, (b) strips EXIF — including the GPS position of where
 * a child was photographed, and (c) shrinks phone-sized photos for mobile data.
 */

export const MAX_PHOTOS_PER_POST = 10
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024
const FULL_MAX_EDGE = 1600
const MEDIUM_MAX_EDGE = 960
const THUMB_MAX_EDGE = 480
/** Refuse decompression bombs: a tiny file that expands to a huge bitmap. */
const MAX_INPUT_PIXELS = 50_000_000

const ALLOWED_FORMATS = new Set(['jpeg', 'png', 'webp'])

export class UnsupportedImageError extends Error {
  constructor(message = 'Only JPEG, PNG and WebP photos are allowed') {
    super(message)
    this.name = 'UnsupportedImageError'
  }
}

export interface ProcessedImage {
  full: Buffer
  /** wide cells of the feed: sharp on a phone, a third of the full size */
  medium: Buffer
  thumb: Buffer
  width: number
  height: number
}

export async function processImage(input: Buffer): Promise<ProcessedImage> {
  let format: string | undefined
  try {
    // Trust the decoded content, never the file name or declared type. SVG and
    // other formats libvips can read are rejected here on purpose (SVG is XML).
    format = (await sharp(input, { limitInputPixels: MAX_INPUT_PIXELS }).metadata()).format
  } catch {
    throw new UnsupportedImageError()
  }
  if (!format || !ALLOWED_FORMATS.has(format)) throw new UnsupportedImageError()

  try {
    // rotate() applies the EXIF orientation, then re-encoding drops all metadata.
    const base = () =>
      sharp(input, { limitInputPixels: MAX_INPUT_PIXELS, failOn: 'error' }).rotate()

    const fullBuf = await base()
      .resize({
        width: FULL_MAX_EDGE,
        height: FULL_MAX_EDGE,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .jpeg({ quality: 82, mozjpeg: true })
      .toBuffer({ resolveWithObject: true })

    const mediumBuf = await base()
      .resize({
        width: MEDIUM_MAX_EDGE,
        height: MEDIUM_MAX_EDGE,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .jpeg({ quality: 78, mozjpeg: true })
      .toBuffer()

    const thumbBuf = await base()
      .resize({
        width: THUMB_MAX_EDGE,
        height: THUMB_MAX_EDGE,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .jpeg({ quality: 72, mozjpeg: true })
      .toBuffer()

    return {
      full: fullBuf.data,
      medium: mediumBuf,
      thumb: thumbBuf,
      width: fullBuf.info.width,
      height: fullBuf.info.height,
    }
  } catch {
    throw new UnsupportedImageError('The photo could not be read')
  }
}

export type MediaSize = 'full' | 'medium' | 'thumb'

export const newMediaId = () => randomUUID()

export const mediaKey = (orgId: string, mediaId: string, size: MediaSize) =>
  `orgs/${orgId}/posts/${mediaId}/${size}.jpg`

export async function saveMedia(
  orgId: string,
  mediaId: string,
  image: ProcessedImage
): Promise<void> {
  const bucket = await getStorageBucket()
  const metadata = { contentType: 'image/jpeg', cacheControl: 'private, max-age=0' }
  await Promise.all([
    bucket
      .file(mediaKey(orgId, mediaId, 'full'))
      .save(image.full, { contentType: 'image/jpeg', metadata }),
    bucket
      .file(mediaKey(orgId, mediaId, 'medium'))
      .save(image.medium, { contentType: 'image/jpeg', metadata }),
    bucket
      .file(mediaKey(orgId, mediaId, 'thumb'))
      .save(image.thumb, { contentType: 'image/jpeg', metadata }),
  ])
}

/**
 * A readable stream of the stored photo, or null when it is gone. One storage
 * round trip: the stream itself says "not found", so there is no separate exists().
 */
export async function openMedia(
  orgId: string,
  mediaId: string,
  size: MediaSize
): Promise<Readable | null> {
  const stream = await openExact(orgId, mediaId, size)
  // Photos published before the medium size existed only have the full one.
  if (!stream && size === 'medium') return openExact(orgId, mediaId, 'full')
  return stream
}

async function openExact(
  orgId: string,
  mediaId: string,
  size: MediaSize
): Promise<Readable | null> {
  const bucket = await getStorageBucket()
  const stream = bucket.file(mediaKey(orgId, mediaId, size)).createReadStream()
  return new Promise((resolve, reject) => {
    const onError = (err: unknown) => {
      stream.destroy()
      if ((err as { code?: number }).code === 404) resolve(null)
      else reject(err)
    }
    stream.once('error', onError)
    stream.once('readable', () => {
      stream.off('error', onError)
      resolve(stream)
    })
    stream.once('end', () => {
      stream.off('error', onError)
      resolve(stream)
    })
  })
}

/** Remove the files of deleted media. Best effort: never throws. */
export async function deleteMediaFiles(orgId: string, mediaIds: string[]): Promise<void> {
  if (mediaIds.length === 0) return
  try {
    const bucket = await getStorageBucket()
    await Promise.all(
      mediaIds.flatMap((id) =>
        [
          ...(['full', 'medium', 'thumb'] as const).map((size) => mediaKey(orgId, id, size)),
          // a video's own file; harmless for photos (nothing to delete)
          videoKey(orgId, id),
          // the untouched upload kept next to a shrunk video goes with it
          originalVideoKey(orgId, id),
        ].map((key) =>
          bucket
            .file(key)
            .delete({ ignoreNotFound: true })
            .catch(() => undefined)
        )
      )
    )
  } catch {
    /* the post is already gone for readers; leftover files are reported by the caller's logs */
  }
}
