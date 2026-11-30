import { describe, it, expect, vi } from 'vitest'
import { UploadCancelled, uploadInChunks } from '@/lib/b2b/videoUpload'
import { formatDuration, isVideoFile, photoProblem } from '@/lib/b2b/orgPosts'

const fakeFile = (size: number) => ({
  size,
  slice: (start: number, end: number) => ({ start, end, size: end - start }) as unknown as Blob,
})
const noWait = async () => {}

describe('uploadInChunks', () => {
  it('sends every part in order, the last one short, and reports progress', async () => {
    const sent: Array<[number, number]> = []
    const progress: number[] = []

    await uploadInChunks({
      file: fakeFile(250),
      chunkSize: 100,
      send: async (i, part) => void sent.push([i, part.size]),
      onProgress: (f) => progress.push(f),
    })

    expect(sent).toEqual([
      [0, 100],
      [1, 100],
      [2, 50],
    ])
    expect(progress).toEqual([1 / 3, 2 / 3, 1])
  })

  it('retries a part that failed, without resending the ones that went through', async () => {
    const calls: number[] = []
    let failures = 2

    await uploadInChunks({
      file: fakeFile(200),
      chunkSize: 100,
      wait: noWait,
      send: async (i) => {
        calls.push(i)
        if (i === 1 && failures-- > 0) throw new Error('network')
      },
    })

    expect(calls).toEqual([0, 1, 1, 1])
  })

  it('gives up after the retries and says why', async () => {
    const send = vi.fn().mockRejectedValue(new Error('offline'))

    await expect(
      uploadInChunks({ file: fakeFile(100), chunkSize: 100, send, wait: noWait, retries: 2 })
    ).rejects.toThrow('offline')
    expect(send).toHaveBeenCalledTimes(3)
  })

  it('does not retry when the server said no', async () => {
    const send = vi.fn().mockRejectedValue(Object.assign(new Error('bad part'), { status: 400 }))

    await expect(
      uploadInChunks({ file: fakeFile(100), chunkSize: 100, send, wait: noWait })
    ).rejects.toThrow('bad part')
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('does retry when the server was busy or slow', async () => {
    const send = vi
      .fn()
      .mockRejectedValueOnce(Object.assign(new Error('busy'), { status: 429 }))
      .mockResolvedValue(undefined)

    await uploadInChunks({ file: fakeFile(100), chunkSize: 100, send, wait: noWait })

    expect(send).toHaveBeenCalledTimes(2)
  })

  it('stops as soon as it is cancelled', async () => {
    const signal = { aborted: false }
    const sent: number[] = []

    await expect(
      uploadInChunks({
        file: fakeFile(500),
        chunkSize: 100,
        signal,
        send: async (i) => {
          sent.push(i)
          if (i === 1) signal.aborted = true
        },
      })
    ).rejects.toBeInstanceOf(UploadCancelled)
    expect(sent).toEqual([0, 1])
  })
})

describe('picking videos in the composer', () => {
  it('tells videos from photos', () => {
    expect(isVideoFile({ type: 'video/mp4' })).toBe(true)
    expect(isVideoFile({ type: 'image/jpeg' })).toBe(false)
  })

  it('accepts MP4 and MOV within the size limit only', () => {
    expect(photoProblem({ type: 'video/mp4', size: 50 * 1024 * 1024 })).toBeNull()
    expect(photoProblem({ type: 'video/quicktime', size: 1000 })).toBeNull()
    expect(photoProblem({ type: 'video/webm', size: 1000 })).toBe('videoType')
    expect(photoProblem({ type: 'video/mp4', size: 201 * 1024 * 1024 })).toBe('videoSize')
  })

  it('keeps the photo rules as they were', () => {
    expect(photoProblem({ type: 'image/jpeg', size: 1000 })).toBeNull()
    expect(photoProblem({ type: 'image/gif', size: 1000 })).toBe('type')
    expect(photoProblem({ type: 'image/jpeg', size: 11 * 1024 * 1024 })).toBe('size')
  })

  it('shows a length like a video player does', () => {
    expect(formatDuration(5)).toBe('0:05')
    expect(formatDuration(65.4)).toBe('1:05')
    expect(formatDuration(754)).toBe('12:34')
    expect(formatDuration(null)).toBe('')
    expect(formatDuration(Number.NaN)).toBe('')
  })
})
