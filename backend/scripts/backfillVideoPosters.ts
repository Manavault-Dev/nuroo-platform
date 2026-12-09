/**
 * One-time: replace black video posters in ONE organization's news with a real frame of the
 * video. Posts, ids and the videos themselves are not touched; only the three poster pictures
 * (`thumb`, `medium`, `full`) of a video whose stored poster is black are rewritten.
 *
 * Needs ffmpeg on this machine. The dry run only READS: it downloads each poster (a few KB)
 * and reports which ones are black. Nothing is written without --apply.
 *
 * Usage:
 *   npx tsx scripts/backfillVideoPosters.ts --org <orgId>                 # dry run (default)
 *   npx tsx scripts/backfillVideoPosters.ts --org <orgId> --apply         # write
 *   add --post <postId> to limit it to one post
 */
import { createWriteStream } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pipeline } from 'node:stream/promises'

import {
  getFirestore,
  getStorageBucket,
  initializeFirebaseAdmin,
} from '../src/infrastructure/database/firebase.js'
import { mediaKey, processImage, saveMedia } from '../src/domains/orgPosts/orgPosts.media.js'
import { findGoodFrame, isBlankImage } from '../src/domains/orgPosts/orgPosts.posterBackfill.js'
import { videoKey } from '../src/domains/orgPosts/orgPosts.video.js'
import type { PostMediaRef } from '../src/domains/orgPosts/orgPosts.service.js'

const args = process.argv.slice(2)
const apply = args.includes('--apply')
const flag = (name: string) => {
  const i = args.indexOf(name)
  return i >= 0 ? args[i + 1] : undefined
}
const orgId = flag('--org')
const onlyPost = flag('--post')

/** The stored poster, or null when the file is not there. */
async function readPoster(
  bucket: Awaited<ReturnType<typeof getStorageBucket>>,
  orgId: string,
  mediaId: string
): Promise<Buffer | null> {
  try {
    const [data] = await bucket.file(mediaKey(orgId, mediaId, 'thumb')).download()
    return data
  } catch (err) {
    if ((err as { code?: number }).code === 404) return null
    throw err
  }
}

async function main() {
  if (!orgId) throw new Error('Pass --org <orgId>: this never runs over every organization.')
  initializeFirebaseAdmin()
  const db = getFirestore()
  const bucket = await getStorageBucket()

  const posts = onlyPost
    ? [await db.doc(`organizations/${orgId}/posts/${onlyPost}`).get()]
    : (await db.collection(`organizations/${orgId}/posts`).get()).docs

  const counts = {
    videos: 0,
    noPoster: 0,
    black: 0,
    missingFile: 0,
    fixed: 0,
    noGoodFrame: 0,
    failed: 0,
  }
  const dir = await mkdtemp(join(tmpdir(), 'nuroo-posters-'))
  try {
    for (const post of posts) {
      // a deleted post has no files on purpose (they are removed with it)
      if (!post.exists || post.data()?.deletedAt) continue
      const media = (post.data()?.media ?? []) as PostMediaRef[]
      for (const m of media.filter((x) => x.kind === 'video')) {
        counts.videos++
        if (m.hasPoster !== true) {
          counts.noPoster++
          continue
        }
        const poster = await readPoster(bucket, orgId, m.id)
        const missing = poster === null
        if (!missing && !(await isBlankImage(poster))) continue
        if (missing) counts.missingFile++
        else counts.black++
        console.log(
          `${missing ? 'poster file missing' : 'black poster'}: post ${post.id} video ${m.id} (${m.duration ?? '?'} s)`
        )
        if (!apply) continue

        try {
          const local = join(dir, m.id)
          await pipeline(
            bucket.file(videoKey(orgId, m.id)).createReadStream(),
            createWriteStream(local)
          )
          const frame = await findGoodFrame(local, m.duration)
          await rm(local, { force: true })
          if (!frame) {
            counts.noGoodFrame++
            console.log('  no usable frame found, left as it was')
            continue
          }
          await saveMedia(orgId, m.id, await processImage(frame))
          counts.fixed++
          console.log('  poster replaced')
        } catch (err) {
          counts.failed++
          console.log(`  failed: ${err instanceof Error ? err.message : err}`)
        }
      }
    }
  } finally {
    await rm(dir, { recursive: true, force: true })
  }

  console.log(apply ? 'APPLIED' : 'DRY RUN (nothing written; add --apply to write)')
  console.log(counts)
}

main().then(
  () => process.exit(0),
  (err) => {
    console.error(err instanceof Error ? err.message : err)
    process.exit(1)
  }
)
