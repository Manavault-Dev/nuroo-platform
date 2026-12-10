import { createWriteStream } from 'node:fs'
import { rm, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import type { Firestore } from 'firebase-admin/firestore'

import { getStorageBucket } from '../../infrastructure/database/firebase.js'
import type { PostMediaRef } from './orgPosts.service.js'
import { originalVideoKey, videoKey } from './orgPosts.video.js'
import {
  SHRINK_ABOVE_BITS_PER_SECOND,
  bitsPerSecond,
  isGoodResult,
  probe,
  transcode,
} from './orgPosts.videoTranscode.js'

/**
 * Shrinks one stored video in place (see docs/adr/0001-shrink-new-videos-on-upload.md).
 *
 * The original is kept as `<video>.original`. The recorded `bytes` and `mime` (which the
 * server sends the video with) are updated on the video's media record and on its post.
 * If anything fails after the file was replaced, the original is put back.
 */

export type ShrinkOutcome = 'shrunk' | 'light' | 'already' | 'missing' | 'unusable'

/** The few storage operations this needs (a real bucket, or a fake one in tests). */
export interface VideoStorage {
  exists(key: string): Promise<boolean>
  downloadTo(key: string, path: string): Promise<void>
  copy(from: string, to: string): Promise<void>
  remove(key: string): Promise<void>
  uploadFrom(path: string, key: string, metadata: Record<string, string>): Promise<void>
}

export async function bucketStorage(): Promise<VideoStorage> {
  const bucket = await getStorageBucket()
  return {
    exists: async (key) => (await bucket.file(key).exists())[0],
    downloadTo: (key, path) =>
      pipeline(bucket.file(key).createReadStream(), createWriteStream(path)),
    copy: async (from, to) => void (await bucket.file(from).copy(bucket.file(to))),
    remove: async (key) => void (await bucket.file(key).delete({ ignoreNotFound: true })),
    uploadFrom: async (path, key, metadata) =>
      void (await bucket.upload(path, { destination: key, metadata })),
  }
}

export interface ShrinkInput {
  db: Firestore
  storage: VideoStorage
  orgId: string
  mediaId: string
  workDir: string
  /** wait before the second size check (see recordSize); 0 in tests */
  settleMs?: number
}

/** Writes the stored file's size and type onto the media record and its post, if it has one. */
export async function recordSize(
  db: Firestore,
  orgId: string,
  mediaId: string,
  bytes: number,
  mime: string
): Promise<void> {
  await db.runTransaction(async (tx) => {
    const mediaRef = db.doc(`organizations/${orgId}/postMedia/${mediaId}`)
    const record = await tx.get(mediaRef)
    if (!record.exists) return
    const postId = record.data()?.postId as string | null | undefined
    const postRef = postId ? db.doc(`organizations/${orgId}/posts/${postId}`) : null
    const post = postRef ? await tx.get(postRef) : null

    tx.update(mediaRef, { bytes, mime })
    if (postRef && post?.exists) {
      const media = ((post.data()?.media ?? []) as PostMediaRef[]).map((e) =>
        e.id === mediaId ? { ...e, bytes, mime } : e
      )
      tx.update(postRef, { media })
    }
  })
}

export async function shrinkStoredVideo(input: ShrinkInput): Promise<ShrinkOutcome> {
  const { db, storage, orgId, mediaId, workDir } = input
  const record = await db.doc(`organizations/${orgId}/postMedia/${mediaId}`).get()
  const data = record.data()
  if (!data || data.deletedAt || data.kind !== 'video') return 'missing'

  const key = videoKey(orgId, mediaId)
  const originalKey = originalVideoKey(orgId, mediaId)
  if (await storage.exists(originalKey)) return 'already'
  if (!(await storage.exists(key))) return 'missing'

  const src = join(workDir, `${mediaId}.src`)
  const out = join(workDir, `${mediaId}.mp4`)
  let replaced = false
  let beforeBytes = 0
  const originalMime = String(data.mime)
  try {
    await storage.downloadTo(key, src)
    const before = { ...(await probe(src)), bytes: (await stat(src)).size }
    beforeBytes = before.bytes
    if (bitsPerSecond(before.bytes, before.duration) <= SHRINK_ABOVE_BITS_PER_SECOND) {
      return 'light'
    }

    await transcode(src, out)
    const after = { ...(await probe(out)), bytes: (await stat(out)).size }
    if (!isGoodResult(before, after)) return 'unusable'

    await storage.copy(key, originalKey)
    replaced = true
    await storage.uploadFrom(out, key, {
      contentType: 'video/mp4',
      cacheControl: 'private, max-age=0',
      contentDisposition: 'inline',
    })
    await recordSize(db, orgId, mediaId, after.bytes, 'video/mp4')
    // A post that is being published at this very moment may copy the old size from the
    // media record just before it was updated: check once more after it has settled.
    if (input.settleMs) await new Promise((resolve) => setTimeout(resolve, input.settleMs))
    await recordSize(db, orgId, mediaId, after.bytes, 'video/mp4')
    // The post may have been deleted while this ran (its files are removed with it, and
    // nothing of a deleted post may come back): take away what this run put there.
    const now = (await db.doc(`organizations/${orgId}/postMedia/${mediaId}`).get()).data()
    if (now?.deletedAt) {
      await Promise.all([storage.remove(key), storage.remove(originalKey)])
      return 'missing'
    }
    return 'shrunk'
  } catch (err) {
    if (replaced) {
      await storage.copy(originalKey, key)
      await recordSize(db, orgId, mediaId, beforeBytes, originalMime)
    }
    throw err
  } finally {
    await rm(src, { force: true })
    await rm(out, { force: true })
  }
}
