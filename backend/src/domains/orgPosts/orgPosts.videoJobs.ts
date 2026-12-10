import type { Firestore } from 'firebase-admin/firestore'

/**
 * The queue of videos waiting to be shrunk (see docs/adr/0001-shrink-new-videos-on-upload.md).
 *
 * One document per video in `videoJobs`, readable by the server only. The API adds one when
 * an upload finishes and starts the Cloud Run Job; the job takes jobs one at a time. Anything
 * the job did not finish (it crashed, or the start request was lost) stays in the queue and is
 * picked up by the next run, so nothing depends on a single start request arriving.
 */

export const VIDEO_JOBS = 'videoJobs'
/** A job "running" for longer than this was abandoned by a crashed run. */
export const STALE_RUNNING_MS = 20 * 60 * 1000
export const MAX_ATTEMPTS = 3

export const videoJobId = (orgId: string, mediaId: string) => `${orgId}__${mediaId}`

export interface ClaimedVideoJob {
  id: string
  orgId: string
  mediaId: string
  attempts: number
}

export async function enqueueVideoShrink(
  db: Firestore,
  orgId: string,
  mediaId: string,
  now = new Date()
): Promise<void> {
  await db.doc(`${VIDEO_JOBS}/${videoJobId(orgId, mediaId)}`).set({
    orgId,
    mediaId,
    status: 'queued',
    attempts: 0,
    createdAt: now,
    updatedAt: now,
  })
}

/**
 * Takes the next waiting video for this run, or null when there is none. Jobs already
 * tried MAX_ATTEMPTS times are marked failed instead of being retried forever.
 */
export async function claimNextVideoJob(
  db: Firestore,
  now = new Date()
): Promise<ClaimedVideoJob | null> {
  const [queued, running] = await Promise.all([
    db.collection(VIDEO_JOBS).where('status', '==', 'queued').limit(10).get(),
    db.collection(VIDEO_JOBS).where('status', '==', 'running').limit(10).get(),
  ])
  const abandoned = running.docs.filter((d) => {
    const updatedAt = d.data().updatedAt?.toDate?.() ?? d.data().updatedAt
    return updatedAt instanceof Date && now.getTime() - updatedAt.getTime() > STALE_RUNNING_MS
  })

  for (const candidate of [...queued.docs, ...abandoned]) {
    const claimed = await db.runTransaction(async (tx) => {
      const fresh = await tx.get(candidate.ref)
      const data = fresh.data()
      if (!data) return null
      const stillWaiting =
        data.status === 'queued' ||
        (data.status === 'running' &&
          now.getTime() - (data.updatedAt?.toDate?.() ?? data.updatedAt).getTime() >
            STALE_RUNNING_MS)
      if (!stillWaiting) return null
      const attempts = Number(data.attempts ?? 0) + 1
      if (attempts > MAX_ATTEMPTS) {
        tx.update(candidate.ref, { status: 'failed', updatedAt: now, error: 'too many attempts' })
        return null
      }
      tx.update(candidate.ref, { status: 'running', attempts, updatedAt: now })
      return {
        id: candidate.id,
        orgId: String(data.orgId),
        mediaId: String(data.mediaId),
        attempts,
      }
    })
    if (claimed) return claimed
  }
  return null
}

/** `done`, or back to `queued` for another try (the caller decides), or `failed`. */
export async function finishVideoJob(
  db: Firestore,
  id: string,
  status: 'done' | 'queued' | 'failed',
  info: { outcome?: string; error?: string } = {},
  now = new Date()
): Promise<void> {
  await db.doc(`${VIDEO_JOBS}/${id}`).update({
    status,
    updatedAt: now,
    ...(info.outcome ? { outcome: info.outcome } : {}),
    ...(info.error ? { error: info.error.slice(0, 300) } : {}),
  })
}

/**
 * Starts the Cloud Run Job. The job drains the queue, so it needs no arguments and this
 * only has to arrive once. Never throws: a failed start leaves the video as it was.
 * Does nothing where VIDEO_SHRINK_JOB (the job's full resource name) is not set.
 */
export async function startVideoShrinkJob(
  log: { warn: (details: object, message: string) => void } = console as never
): Promise<void> {
  const job = process.env.VIDEO_SHRINK_JOB
  if (!job) return
  try {
    const tokenResponse = await fetch(
      'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token',
      { headers: { 'Metadata-Flavor': 'Google' }, signal: AbortSignal.timeout(3000) }
    )
    const { access_token: token } = (await tokenResponse.json()) as { access_token?: string }
    if (!token) throw new Error('no access token')
    const res = await fetch(`https://run.googleapis.com/v2/${job}:run`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: '{}',
      signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) log.warn({ status: res.status }, 'video shrink job did not start')
  } catch (err) {
    log.warn(
      { err: err instanceof Error ? err.message : String(err) },
      'video shrink job did not start'
    )
  }
}
