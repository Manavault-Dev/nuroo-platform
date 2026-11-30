/**
 * Uploading one video in parts. A phone clip is far bigger than a single request may
 * be, and a flaky connection should cost one part, not the whole video.
 *
 * Pure: the network is passed in, so the rules (order, retries, progress, cancel) are
 * unit-tested.
 */

export interface ChunkUploadOptions {
  file: { size: number; slice(start: number, end: number): Blob }
  chunkSize: number
  /** Sends part `index`. Throws on failure. */
  send: (index: number, part: Blob) => Promise<void>
  /** 0..1 */
  onProgress?: (fraction: number) => void
  signal?: { aborted: boolean }
  /** extra tries per part after the first (default 2) */
  retries?: number
  /** wait before a retry; injectable for tests */
  wait?: (attempt: number) => Promise<void>
}

export class UploadCancelled extends Error {
  constructor() {
    super('Upload cancelled')
    this.name = 'UploadCancelled'
  }
}

const defaultWait = (attempt: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, 600 * 2 ** attempt))

/** Errors a retry cannot fix (the server said "no"). */
const isFinal = (err: unknown): boolean => {
  const status = (err as { status?: number } | null)?.status
  return (
    typeof status === 'number' && status >= 400 && status < 500 && status !== 408 && status !== 429
  )
}

export async function uploadInChunks(opts: ChunkUploadOptions): Promise<void> {
  const { file, chunkSize, send, onProgress, signal } = opts
  const retries = opts.retries ?? 2
  const wait = opts.wait ?? defaultWait
  const total = Math.ceil(file.size / chunkSize)

  for (let index = 0; index < total; index++) {
    if (signal?.aborted) throw new UploadCancelled()
    const part = file.slice(index * chunkSize, Math.min(file.size, (index + 1) * chunkSize))

    for (let attempt = 0; ; attempt++) {
      try {
        await send(index, part)
        break
      } catch (err) {
        if (signal?.aborted) throw new UploadCancelled()
        if (attempt >= retries || isFinal(err)) throw err
        await wait(attempt)
      }
    }
    onProgress?.((index + 1) / total)
  }
}
