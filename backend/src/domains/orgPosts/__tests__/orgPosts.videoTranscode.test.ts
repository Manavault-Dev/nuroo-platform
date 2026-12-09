import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import {
  bitsPerSecond,
  isGoodResult,
  needsShrinking,
  probe,
  transcode,
} from '../orgPosts.videoTranscode.js'

const facts = (over: Partial<Parameters<typeof isGoodResult>[0]> = {}) => ({
  duration: 30,
  videoCodec: 'h264',
  width: 720,
  height: 1280,
  bytes: 10_000_000,
  ...over,
})

describe('needsShrinking', () => {
  it('picks phone originals and leaves light videos alone', () => {
    // 40 s, 79 MB = 15.8 Mbit/s: an original
    expect(needsShrinking({ bytes: 78_793_982, duration: 40 })).toBe(true)
    // 59 s, 14 MB = 1.9 Mbit/s: already light
    expect(needsShrinking({ bytes: 14_000_000, duration: 59 })).toBe(false)
  })
  it('does not guess when the numbers are missing', () => {
    expect(needsShrinking({ bytes: 80_000_000 })).toBe(false)
    expect(needsShrinking({ bytes: 80_000_000, duration: null })).toBe(false)
    expect(needsShrinking({ duration: 30 })).toBe(false)
    expect(bitsPerSecond(1000, 0)).toBe(0)
  })
})

describe('isGoodResult', () => {
  const source = facts({ videoCodec: 'hevc', width: 1920, height: 1080, bytes: 80_000_000 })

  it('accepts a lighter H.264 video of the same length', () => {
    expect(isGoodResult(source, facts({ duration: 30.1 }))).toBe(true)
  })
  it('refuses a different length, another codec, an empty file or a bigger one', () => {
    expect(isGoodResult(source, facts({ duration: 12 }))).toBe(false)
    expect(isGoodResult(source, facts({ videoCodec: 'hevc' }))).toBe(false)
    expect(isGoodResult(source, facts({ bytes: 0 }))).toBe(false)
    expect(isGoodResult(source, facts({ bytes: 90_000_000 }))).toBe(false)
    expect(isGoodResult(source, facts({ width: 0 }))).toBe(false)
  })
})

const hasTools = (() => {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' })
    execFileSync('ffprobe', ['-version'], { stdio: 'ignore' })
    return true
  } catch {
    return false
  }
})()

/** The top-level boxes of an MP4/MOV, in file order. */
function boxOrder(path: string): string[] {
  const data = readFileSync(path)
  const order: string[] = []
  for (let pos = 0; pos + 8 <= data.length; ) {
    const size = data.readUInt32BE(pos)
    order.push(data.subarray(pos + 4, pos + 8).toString('latin1'))
    if (size < 8) break
    pos += size
  }
  return order
}

describe.skipIf(!hasTools)('transcode', () => {
  const dir = mkdtempSync(join(tmpdir(), 'transcode-test-'))
  const source = join(dir, 'source.mov')
  const result = join(dir, 'result.mp4')

  beforeAll(async () => {
    // a heavy landscape 1080p clip with the index at the end (as a phone makes it)
    execFileSync(
      'ffmpeg',
      [
        '-v',
        'error',
        '-y',
        '-f',
        'lavfi',
        '-i',
        'testsrc2=s=1920x1080:d=3:r=30',
        '-f',
        'lavfi',
        '-i',
        'sine=d=3',
        '-c:v',
        'libx264',
        '-b:v',
        '15M',
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        source,
      ],
      { stdio: 'ignore' }
    )
    await transcode(source, result)
  })
  afterAll(() => rmSync(dir, { recursive: true, force: true }))

  it('makes a lighter 720p H.264 video of the same length', async () => {
    const before = { ...(await probe(source)), bytes: statSync(source).size }
    const after = { ...(await probe(result)), bytes: statSync(result).size }
    expect(after.videoCodec).toBe('h264')
    expect(Math.min(after.width, after.height)).toBe(720)
    expect(after.width % 2).toBe(0)
    expect(after.bytes).toBeLessThan(before.bytes)
    expect(isGoodResult(before, after)).toBe(true)
  })

  it('puts the index in front so playback starts at once', () => {
    const order = boxOrder(result)
    expect(order.indexOf('moov')).toBeGreaterThan(-1)
    expect(order.indexOf('moov')).toBeLessThan(order.indexOf('mdat'))
  })

  it('fails loudly on a file that is not a video', async () => {
    await expect(transcode(join(dir, 'missing.mov'), join(dir, 'x.mp4'))).rejects.toThrow()
  })
})
