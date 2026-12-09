/**
 * One-time: shrink the heavy phone-original videos of ONE organization's news to 720p H.264
 * (about 3 Mbit/s, index at the front) so they start at once on a parent's phone.
 *
 * Posts, ids and the poster are not touched. For each video that needs it:
 *   1. the original is copied to `<video>.original` in storage (kept: nothing is lost),
 *   2. the video file is replaced by the lighter one,
 *   3. `bytes` and `mime` are updated on the post and on its media record (in a transaction),
 *      because the server sends the video with that length.
 * If the update fails after the file was replaced, the original is put back.
 * A video that already has a `.original` is skipped, so it is safe to run again.
 * A result that is not a playable H.264 video of the same length is not used.
 *
 * Needs ffmpeg and ffprobe on this machine. The dry run only reads.
 *
 * Usage:
 *   npx tsx scripts/transcodeVideos.ts --org <orgId>            # dry run (default)
 *   npx tsx scripts/transcodeVideos.ts --org <orgId> --apply    # write
 *   add --video <mediaId> to limit it to one video
 */
import { mkdtemp, rm, stat } from 'node:fs/promises'
import { createWriteStream } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pipeline } from 'node:stream/promises'

import {
  getFirestore,
  getStorageBucket,
  initializeFirebaseAdmin,
} from '../src/infrastructure/database/firebase.js'
import type { PostMediaRef } from '../src/domains/orgPosts/orgPosts.service.js'
import { videoKey } from '../src/domains/orgPosts/orgPosts.video.js'
import {
  bitsPerSecond,
  isGoodResult,
  needsShrinking,
  probe,
  transcode,
} from '../src/domains/orgPosts/orgPosts.videoTranscode.js'

const args = process.argv.slice(2)
const apply = args.includes('--apply')
const flag = (name: string) => {
  const i = args.indexOf(name)
  return i >= 0 ? args[i + 1] : undefined
}
const orgId = flag('--org')
const onlyVideo = flag('--video')

const mb = (bytes: number) => `${Math.round(bytes / 1e6)} MB`
const mbit = (bytes: number, duration: number) =>
  `${(bitsPerSecond(bytes, duration) / 1e6).toFixed(1)} Mbit/s`

async function main() {
  if (!orgId) throw new Error('Pass --org <orgId>: this never runs over every organization.')
  initializeFirebaseAdmin()
  const db = getFirestore()
  const bucket = await getStorageBucket()

  const posts = await db.collection(`organizations/${orgId}/posts`).get()
  const counts = {
    videos: 0,
    light: 0,
    alreadyDone: 0,
    shrunk: 0,
    skipped: 0,
    failed: 0,
    savedBytes: 0,
  }
  const dir = await mkdtemp(join(tmpdir(), 'nuroo-transcode-'))

  try {
    for (const post of posts.docs) {
      if (post.data().deletedAt) continue // its files were removed with it, on purpose
      for (const m of ((post.data().media ?? []) as PostMediaRef[]).filter(
        (x) => x.kind === 'video'
      )) {
        if (onlyVideo && m.id !== onlyVideo) continue
        counts.videos++
        if (!needsShrinking(m)) {
          counts.light++
          continue
        }
        const key = videoKey(orgId, m.id)
        const originalKey = `${key}.original`
        if ((await bucket.file(originalKey).exists())[0]) {
          counts.alreadyDone++
          continue
        }
        const label = `post ${post.id} video ${m.id}: ${mb(m.bytes ?? 0)}, ${Math.round(m.duration ?? 0)} s, ${mbit(m.bytes ?? 0, m.duration ?? 0)}`
        if (!apply) {
          console.log(`would shrink  ${label}`)
          continue
        }
        console.log(`shrinking     ${label}`)

        const src = join(dir, `${m.id}.src`)
        const out = join(dir, `${m.id}.mp4`)
        let replaced = false
        try {
          await pipeline(bucket.file(key).createReadStream(), createWriteStream(src))
          const before = { ...(await probe(src)), bytes: (await stat(src)).size }
          if (before.bytes !== Number(m.bytes)) {
            throw new Error(`stored size ${before.bytes} differs from the recorded ${m.bytes}`)
          }
          await transcode(src, out)
          const after = { ...(await probe(out)), bytes: (await stat(out)).size }
          if (!isGoodResult(before, after)) {
            counts.skipped++
            console.log('  result is not usable, original left as it was')
            continue
          }

          await bucket.file(key).copy(bucket.file(originalKey))
          replaced = true
          await bucket.upload(out, {
            destination: key,
            metadata: {
              contentType: 'video/mp4',
              cacheControl: 'private, max-age=0',
              contentDisposition: 'inline',
            },
          })
          await db.runTransaction(async (tx) => {
            const mediaRef = db.doc(`organizations/${orgId}/postMedia/${m.id}`)
            const [fresh, record] = await Promise.all([tx.get(post.ref), tx.get(mediaRef)])
            const media = ((fresh.data()?.media ?? []) as PostMediaRef[]).map((e) =>
              e.id === m.id ? { ...e, bytes: after.bytes, mime: 'video/mp4' } : e
            )
            tx.update(post.ref, { media })
            if (record.exists) tx.update(mediaRef, { bytes: after.bytes, mime: 'video/mp4' })
          })
          counts.shrunk++
          counts.savedBytes += before.bytes - after.bytes
          console.log(`  done: ${mb(before.bytes)} -> ${mb(after.bytes)}`)
        } catch (err) {
          counts.failed++
          console.log(`  failed: ${err instanceof Error ? err.message : err}`)
          if (replaced) {
            await bucket.file(originalKey).copy(bucket.file(key))
            console.log('  original put back')
          }
        } finally {
          await rm(src, { force: true })
          await rm(out, { force: true })
        }
      }
    }
  } finally {
    await rm(dir, { recursive: true, force: true })
  }

  console.log(apply ? 'APPLIED' : 'DRY RUN (nothing written; add --apply to write)')
  console.log({ ...counts, savedMB: Math.round(counts.savedBytes / 1e6) })
}

main().then(
  () => process.exit(0),
  (err) => {
    console.error(err instanceof Error ? err.message : err)
    process.exit(1)
  }
)
