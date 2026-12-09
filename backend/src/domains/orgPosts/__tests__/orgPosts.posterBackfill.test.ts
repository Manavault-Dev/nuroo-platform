import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { candidateMoments, findGoodFrame, isBlankImage } from '../orgPosts.posterBackfill.js'

const hasFfmpeg = (() => {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' })
    return true
  } catch {
    return false
  }
})()

const solid = (r: number, g: number, b: number) =>
  sharp({ create: { width: 64, height: 64, channels: 3, background: { r, g, b } } })
    .jpeg()
    .toBuffer()

describe('isBlankImage', () => {
  it('flags a black picture and keeps real ones', async () => {
    expect(await isBlankImage(await solid(0, 0, 0))).toBe(true)
    expect(await isBlankImage(await solid(3, 2, 4))).toBe(true)
    expect(await isBlankImage(await solid(200, 120, 40))).toBe(false)
    expect(await isBlankImage(await solid(30, 30, 30))).toBe(false)
  })

  it('leaves alone what it cannot read', async () => {
    expect(await isBlankImage(Buffer.from('not a picture'))).toBe(false)
  })
})

describe('candidateMoments', () => {
  it('starts early, spreads through the clip and ends at the very start', () => {
    expect(candidateMoments(34)).toEqual([1, 10.2, 17, 25.5, 0])
    expect(candidateMoments(null)).toEqual([1, 3, 5, 7.5, 0])
  })
  it('stays inside a short clip without repeating a moment', () => {
    expect(candidateMoments(0.5).every((t) => t <= 0.5)).toBe(true)
    const moments = candidateMoments(0.5)
    expect(new Set(moments).size).toBe(moments.length)
  })
})

describe.skipIf(!hasFfmpeg)('findGoodFrame', () => {
  const dir = mkdtempSync(join(tmpdir(), 'poster-test-'))
  const video = join(dir, 'v.mp4')
  const allBlack = join(dir, 'black.mp4')

  beforeAll(() => {
    // 2 s of black, then 4 s of colour bars: a frame at 1 s is black, a later one is not
    execFileSync(
      'ffmpeg',
      [
        '-v',
        'error',
        '-y',
        '-f',
        'lavfi',
        '-i',
        'color=c=black:s=320x240:d=2:r=25',
        '-f',
        'lavfi',
        '-i',
        'testsrc2=s=320x240:d=4:r=25',
        '-filter_complex',
        '[0][1]concat=n=2:v=1[v]',
        '-map',
        '[v]',
        '-pix_fmt',
        'yuv420p',
        video,
      ],
      { stdio: 'ignore' }
    )
    execFileSync(
      'ffmpeg',
      [
        '-v',
        'error',
        '-y',
        '-f',
        'lavfi',
        '-i',
        'color=c=black:s=320x240:d=3:r=25',
        '-pix_fmt',
        'yuv420p',
        allBlack,
      ],
      { stdio: 'ignore' }
    )
  })
  afterAll(() => rmSync(dir, { recursive: true, force: true }))

  it('skips the black start and finds a real frame', async () => {
    const frame = await findGoodFrame(video, 6)
    expect(frame).not.toBeNull()
    expect(await isBlankImage(frame!)).toBe(false)
  })

  it('gives up on a video that is black throughout', async () => {
    expect(await findGoodFrame(allBlack, 3)).toBeNull()
  })

  it('gives up on a file that is not a video', async () => {
    expect(await findGoodFrame(join(dir, 'missing.mp4'), 3)).toBeNull()
  })
})
