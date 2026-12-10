import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Firestore } from 'firebase-admin/firestore'

import { FakeDb } from './fakeFirestore.js'
import {
  MAX_ATTEMPTS,
  STALE_RUNNING_MS,
  claimNextVideoJob,
  enqueueVideoShrink,
  finishVideoJob,
  startVideoShrinkJob,
  videoJobId,
} from '../orgPosts.videoJobs.js'

const NOW = new Date('2026-12-10T10:00:00Z')
const setup = () => {
  const fake = new FakeDb()
  return { fake, db: fake as unknown as Firestore }
}
const status = (fake: FakeDb, orgId: string, mediaId: string) =>
  fake.docs.get(`videoJobs/${videoJobId(orgId, mediaId)}`)?.status

describe('the video shrink queue', () => {
  it('hands out a waiting video once and marks it running', async () => {
    const { fake, db } = setup()
    await enqueueVideoShrink(db, 'o1', 'm1', NOW)

    const job = await claimNextVideoJob(db, NOW)
    expect(job).toEqual({ id: 'o1__m1', orgId: 'o1', mediaId: 'm1', attempts: 1 })
    expect(status(fake, 'o1', 'm1')).toBe('running')
    expect(await claimNextVideoJob(db, NOW)).toBeNull() // nobody else gets it
  })

  it('has nothing to give when the queue is empty or everything is finished', async () => {
    const { db } = setup()
    expect(await claimNextVideoJob(db, NOW)).toBeNull()

    await enqueueVideoShrink(db, 'o1', 'm1', NOW)
    const job = await claimNextVideoJob(db, NOW)
    await finishVideoJob(db, job!.id, 'done', { outcome: 'shrunk' }, NOW)
    expect(await claimNextVideoJob(db, NOW)).toBeNull()
  })

  it('takes back a video whose run was abandoned, but not one still being worked on', async () => {
    const { db } = setup()
    await enqueueVideoShrink(db, 'o1', 'm1', NOW)
    await claimNextVideoJob(db, NOW)

    const fiveMinutesLater = new Date(NOW.getTime() + 5 * 60 * 1000)
    expect(await claimNextVideoJob(db, fiveMinutesLater)).toBeNull()

    const muchLater = new Date(NOW.getTime() + STALE_RUNNING_MS + 1000)
    expect(await claimNextVideoJob(db, muchLater)).toMatchObject({ mediaId: 'm1', attempts: 2 })
  })

  it('gives a failing video a few tries and then stops', async () => {
    const { fake, db } = setup()
    await enqueueVideoShrink(db, 'o1', 'm1', NOW)

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      const job = await claimNextVideoJob(db, NOW)
      expect(job?.attempts).toBe(attempt)
      await finishVideoJob(db, job!.id, 'queued', { error: 'ffmpeg failed' }, NOW)
    }
    expect(await claimNextVideoJob(db, NOW)).toBeNull()
    expect(status(fake, 'o1', 'm1')).toBe('failed')
  })

  it('keeps the error short', async () => {
    const { fake, db } = setup()
    await enqueueVideoShrink(db, 'o1', 'm1', NOW)
    await finishVideoJob(db, 'o1__m1', 'failed', { error: 'x'.repeat(1000) }, NOW)
    expect(String(fake.docs.get('videoJobs/o1__m1')?.error).length).toBe(300)
  })
})

describe('starting the Cloud Run Job', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('does nothing where no job is configured', async () => {
    vi.stubEnv('VIDEO_SHRINK_JOB', '')
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    await startVideoShrinkJob({ warn: vi.fn() })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('asks the Cloud Run API to run the job with the service identity', async () => {
    vi.stubEnv('VIDEO_SHRINK_JOB', 'projects/p/locations/r/jobs/j')
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ access_token: 'tkn' }) })
      .mockResolvedValueOnce({ ok: true })
    vi.stubGlobal('fetch', fetchMock)

    await startVideoShrinkJob({ warn: vi.fn() })

    expect(fetchMock).toHaveBeenCalledTimes(2)
    const [url, init] = fetchMock.mock.calls[1] as [string, { headers: Record<string, string> }]
    expect(url).toBe('https://run.googleapis.com/v2/projects/p/locations/r/jobs/j:run')
    expect(init.headers.Authorization).toBe('Bearer tkn')
  })

  it('never throws: a failed start only leaves a warning', async () => {
    vi.stubEnv('VIDEO_SHRINK_JOB', 'projects/p/locations/r/jobs/j')
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network down')))
    const warn = vi.fn()
    await expect(startVideoShrinkJob({ warn })).resolves.toBeUndefined()
    expect(warn).toHaveBeenCalled()

    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce({ ok: true, json: async () => ({ access_token: 't' }) })
        .mockResolvedValueOnce({ ok: false, status: 403 })
    )
    await startVideoShrinkJob({ warn })
    expect(warn).toHaveBeenLastCalledWith({ status: 403 }, 'video shrink job did not start')
  })
})
