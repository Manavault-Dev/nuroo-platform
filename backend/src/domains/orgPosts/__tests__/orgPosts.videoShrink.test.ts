import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Firestore } from 'firebase-admin/firestore'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { FakeDb } from './fakeFirestore.js'

vi.mock('../../../infrastructure/database/firebase.js', () => ({
  getStorageBucket: async () => {
    throw new Error('the real bucket must not be used here')
  },
}))

import { shrinkStoredVideo, type VideoStorage } from '../orgPosts.videoShrink.js'
import { videoKey } from '../orgPosts.video.js'

const hasTools = (() => {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' })
    execFileSync('ffprobe', ['-version'], { stdio: 'ignore' })
    return true
  } catch {
    return false
  }
})()

const ORG = 'o1'
const dir = mkdtempSync(join(tmpdir(), 'shrink-test-'))
const workDir = mkdtempSync(join(tmpdir(), 'shrink-work-'))
let heavy: Buffer
let light: Buffer

const make = (name: string, size: string, bitrate: string, seconds: number) => {
  const path = join(dir, name)
  execFileSync(
    'ffmpeg',
    [
      '-v',
      'error',
      '-y',
      '-f',
      'lavfi',
      '-i',
      `testsrc2=s=${size}:d=${seconds}:r=30`,
      '-f',
      'lavfi',
      '-i',
      `sine=d=${seconds}`,
      '-c:v',
      'libx264',
      '-b:v',
      bitrate,
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      path,
    ],
    { stdio: 'ignore' }
  )
  return readFileSync(path)
}

class FakeStorage implements VideoStorage {
  files = new Map<string, Buffer>()
  failUpload = false
  exists = async (key: string) => this.files.has(key)
  downloadTo = async (key: string, path: string) => writeFileSync(path, this.files.get(key)!)
  copy = async (from: string, to: string) => void this.files.set(to, this.files.get(from)!)
  remove = async (key: string) => void this.files.delete(key)
  uploadFrom = async (path: string, key: string) => {
    if (this.failUpload) throw new Error('upload failed')
    this.files.set(key, readFileSync(path))
  }
}

// real ffmpeg: a 1080p clip takes several seconds to shrink
describe.skipIf(!hasTools)('shrinking a stored video', { timeout: 60_000 }, () => {
  let fake: FakeDb
  let storage: FakeStorage
  const db = () => fake as unknown as Firestore
  const run = (mediaId: string) =>
    shrinkStoredVideo({ db: db(), storage, orgId: ORG, mediaId, workDir })

  beforeAll(() => {
    heavy = make('heavy.mp4', '1920x1080', '15M', 3)
    light = make('light.mp4', '320x240', '300k', 3)
  })
  afterAll(() => {
    rmSync(dir, { recursive: true, force: true })
    rmSync(workDir, { recursive: true, force: true })
  })

  /** A published video: its media record, its post, and its file. */
  function seed(mediaId: string, file: Buffer, extra: Record<string, unknown> = {}) {
    storage.files.set(videoKey(ORG, mediaId), file)
    fake.seed(`organizations/${ORG}/postMedia/${mediaId}`, {
      kind: 'video',
      bytes: file.length,
      mime: 'video/quicktime',
      postId: 'p1',
      deletedAt: null,
      ...extra,
    })
    fake.seed(`organizations/${ORG}/posts/p1`, {
      media: [
        { id: mediaId, kind: 'video', bytes: file.length, mime: 'video/quicktime', duration: 3 },
        { id: 'photo1', kind: 'image' },
      ],
    })
  }
  const postVideo = () =>
    (fake.docs.get(`organizations/${ORG}/posts/p1`)!.media as Array<Record<string, unknown>>)[0]

  beforeEach(() => {
    fake = new FakeDb()
    storage = new FakeStorage()
  })

  it('replaces a heavy video, keeps the original, and updates the recorded size everywhere', async () => {
    seed('m1', heavy)

    expect(await run('m1')).toBe('shrunk')

    const stored = storage.files.get(videoKey(ORG, 'm1'))!
    expect(stored.length).toBeLessThan(heavy.length)
    expect(storage.files.get(`${videoKey(ORG, 'm1')}.original`)).toEqual(heavy)
    const record = fake.docs.get(`organizations/${ORG}/postMedia/m1`)!
    expect(record).toMatchObject({ bytes: stored.length, mime: 'video/mp4' })
    expect(postVideo()).toMatchObject({ id: 'm1', bytes: stored.length, mime: 'video/mp4' })
    // the other media of the post is untouched
    expect((fake.docs.get(`organizations/${ORG}/posts/p1`)!.media as unknown[])[1]).toEqual({
      id: 'photo1',
      kind: 'image',
    })
  })

  it('does it once: a second run finds the original and leaves everything alone', async () => {
    seed('m1', heavy)
    await run('m1')
    const after = storage.files.get(videoKey(ORG, 'm1'))
    expect(await run('m1')).toBe('already')
    expect(storage.files.get(videoKey(ORG, 'm1'))).toBe(after)
  })

  it('leaves a video that is already light', async () => {
    seed('m2', light)
    expect(await run('m2')).toBe('light')
    expect(storage.files.get(videoKey(ORG, 'm2'))).toEqual(light)
    expect(storage.files.has(`${videoKey(ORG, 'm2')}.original`)).toBe(false)
  })

  it('works for a video that is not part of a post yet', async () => {
    seed('m3', heavy, { postId: null })
    expect(await run('m3')).toBe('shrunk')
    expect(fake.docs.get(`organizations/${ORG}/postMedia/m3`)).toMatchObject({ mime: 'video/mp4' })
  })

  it('puts the original back when something fails after the file was replaced', async () => {
    seed('m4', heavy)
    ;(storage as FakeStorage).failUpload = true

    await expect(run('m4')).rejects.toThrow('upload failed')

    expect(storage.files.get(videoKey(ORG, 'm4'))).toEqual(heavy)
    expect(fake.docs.get(`organizations/${ORG}/postMedia/m4`)).toMatchObject({
      bytes: heavy.length,
      mime: 'video/quicktime',
    })
    expect(postVideo()).toMatchObject({ bytes: heavy.length, mime: 'video/quicktime' })
  })

  it('removes what it made when the post was deleted while it ran', async () => {
    seed('m7', heavy)
    // deleted just as the new file lands: the upload of the shrunk file is where it happens
    const upload = storage.uploadFrom
    storage.uploadFrom = async (path: string, key: string) => {
      await upload(path, key)
      fake.docs.set(`organizations/${ORG}/postMedia/m7`, {
        ...fake.docs.get(`organizations/${ORG}/postMedia/m7`)!,
        deletedAt: new Date(),
      })
    }

    expect(await run('m7')).toBe('missing')
    expect(storage.files.has(videoKey(ORG, 'm7'))).toBe(false)
    expect(storage.files.has(`${videoKey(ORG, 'm7')}.original`)).toBe(false)
  })

  it('skips what is gone: no record, a deleted one, or no file', async () => {
    expect(await run('nope')).toBe('missing')

    seed('m5', heavy, { deletedAt: new Date() })
    expect(await run('m5')).toBe('missing')

    seed('m6', heavy)
    storage.files.delete(videoKey(ORG, 'm6'))
    expect(await run('m6')).toBe('missing')
  })
})
