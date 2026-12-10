import '../instrument.js'

import * as Sentry from '@sentry/node'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { getFirestore, initializeFirebaseAdmin } from '../infrastructure/database/firebase.js'
import {
  MAX_ATTEMPTS,
  claimNextVideoJob,
  finishVideoJob,
} from '../domains/orgPosts/orgPosts.videoJobs.js'
import { bucketStorage, shrinkStoredVideo } from '../domains/orgPosts/orgPosts.videoShrink.js'

/**
 * Cloud Run Job: shrinks every video waiting in the queue, then exits.
 * Started by the API when an upload finishes. See docs/adr/0001-shrink-new-videos-on-upload.md.
 */
async function main() {
  initializeFirebaseAdmin()
  const db = getFirestore()
  const storage = await bucketStorage()
  const workDir = await mkdtemp(join(tmpdir(), 'nuroo-shrink-'))
  let done = 0
  let failed = 0

  try {
    for (let job = await claimNextVideoJob(db); job; job = await claimNextVideoJob(db)) {
      try {
        const outcome = await shrinkStoredVideo({
          db,
          storage,
          orgId: job.orgId,
          mediaId: job.mediaId,
          workDir,
          settleMs: 15_000,
        })
        await finishVideoJob(db, job.id, 'done', { outcome })
        console.log(JSON.stringify({ event: 'video_shrink', mediaId: job.mediaId, outcome }))
        done++
      } catch (err) {
        const retry = job.attempts < MAX_ATTEMPTS
        await finishVideoJob(db, job.id, retry ? 'queued' : 'failed', {
          error: err instanceof Error ? err.message : String(err),
        })
        // ids only: no file names or content in the error report
        Sentry.captureException(err, {
          tags: { feature: 'video_shrink' },
          extra: { orgId: job.orgId, mediaId: job.mediaId, attempt: job.attempts, retry },
        })
        console.error(JSON.stringify({ event: 'video_shrink_failed', mediaId: job.mediaId, retry }))
        failed++
      }
    }
  } finally {
    await rm(workDir, { recursive: true, force: true })
    await Sentry.flush(5000)
  }
  console.log(JSON.stringify({ event: 'video_shrink_run', done, failed }))
}

main().then(
  () => process.exit(0),
  (err) => {
    Sentry.captureException(err)
    console.error(err instanceof Error ? err.message : err)
    void Sentry.flush(5000).then(() => process.exit(1))
  }
)
