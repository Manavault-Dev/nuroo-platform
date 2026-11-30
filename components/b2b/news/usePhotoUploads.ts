'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { apiClient, ApiError } from '@/lib/b2b/api'
import {
  MAX_PHOTOS,
  MAX_VIDEOS,
  MAX_VIDEO_SECONDS,
  isVideoFile,
  photoProblem,
} from '@/lib/b2b/orgPosts'
import { UploadCancelled, uploadInChunks } from '@/lib/b2b/videoUpload'
import { readVideoMeta } from '@/lib/b2b/videoMeta'

export type PhotoErrorKey =
  | 'type'
  | 'size'
  | 'tooLarge'
  | 'unsupported'
  | 'pending'
  | 'failed'
  | 'videoType'
  | 'videoSize'
  | 'videoTooLong'
  | 'videoUnsupported'
  | 'videoLimit'

export interface DraftPhoto {
  localId: string
  kind: 'image' | 'video'
  /** local preview: the picture itself, or a still frame of the video ('' when none) */
  previewUrl: string
  status: 'uploading' | 'ready' | 'error'
  mediaId?: string
  error?: PhotoErrorKey
  /** videos: 0..1 while the parts are being sent */
  progress?: number
  /** videos: length in seconds, when the browser could read it */
  duration?: number
}

function errorKeyFrom(err: unknown): PhotoErrorKey {
  if (err instanceof ApiError) {
    if (err.code === 'TOO_LARGE' || err.status === 413) return 'tooLarge'
    if (err.code === 'TOO_LONG') return 'videoTooLong'
    if (err.code === 'UNSUPPORTED_IMAGE') return 'unsupported'
    if (err.code === 'UNSUPPORTED_VIDEO') return 'videoUnsupported'
    if (err.code === 'PENDING_LIMIT') return 'pending'
  }
  return 'failed'
}

/** Photos and videos being attached to a draft: pick, upload right away, remove. */
export function usePhotoUploads(orgId: string | undefined) {
  const [photos, setPhotos] = useState<DraftPhoto[]>([])
  const counter = useRef(0)
  const alive = useRef(true)
  const urls = useRef(new Set<string>())
  /** per video being sent: lets removing it stop the upload */
  const running = useRef(new Map<string, { signal: { aborted: boolean }; uploadId?: string }>())

  useEffect(() => {
    alive.current = true
    const created = urls.current
    const uploads = running.current
    return () => {
      alive.current = false
      uploads.forEach((u) => {
        u.signal.aborted = true
      })
      created.forEach((u) => URL.revokeObjectURL(u))
      created.clear()
    }
  }, [])

  const patch = useCallback((localId: string, change: Partial<DraftPhoto>) => {
    if (!alive.current) return
    setPhotos((prev) => prev.map((p) => (p.localId === localId ? { ...p, ...change } : p)))
  }, [])

  const upload = useCallback(
    async (localId: string, file: File) => {
      if (!orgId) return patch(localId, { status: 'error', error: 'failed' })
      try {
        const res = await apiClient.uploadPostPhoto(orgId, file)
        patch(localId, { status: 'ready', mediaId: res.mediaId })
      } catch (err) {
        patch(localId, { status: 'error', error: errorKeyFrom(err) })
      }
    },
    [orgId, patch]
  )

  const uploadVideo = useCallback(
    async (localId: string, file: File) => {
      if (!orgId) return patch(localId, { status: 'error', error: 'failed' })
      const job: { signal: { aborted: boolean }; uploadId?: string } = {
        signal: { aborted: false },
      }
      running.current.set(localId, job)
      try {
        // The browser reads the length and makes a still frame. When it cannot decode
        // the file (a codec it lacks) the video is still sent, just without a poster.
        const meta = await readVideoMeta(file).catch(() => null)
        if (job.signal.aborted) return
        if (meta && meta.duration > MAX_VIDEO_SECONDS) {
          return patch(localId, { status: 'error', error: 'videoTooLong' })
        }
        if (meta?.poster) {
          const previewUrl = URL.createObjectURL(meta.poster)
          urls.current.add(previewUrl)
          patch(localId, { previewUrl, duration: meta.duration })
        } else if (meta) {
          patch(localId, { duration: meta.duration })
        }

        const started = await apiClient.startPostVideo(orgId, {
          size: file.size,
          mime: file.type,
          ...(meta && meta.width > 0 ? { width: meta.width, height: meta.height } : {}),
          ...(meta ? { duration: meta.duration } : {}),
        })
        job.uploadId = started.uploadId
        await uploadInChunks({
          file,
          chunkSize: started.chunkSize,
          signal: job.signal,
          send: (index, part) =>
            apiClient.uploadPostVideoChunk(orgId, started.uploadId, index, part),
          onProgress: (progress) => patch(localId, { progress }),
        })
        const done = await apiClient.finishPostVideo(orgId, started.uploadId, meta?.poster ?? null)
        patch(localId, { status: 'ready', mediaId: done.mediaId, progress: 1 })
      } catch (err) {
        if (err instanceof UploadCancelled) return
        patch(localId, { status: 'error', error: errorKeyFrom(err) })
      } finally {
        running.current.delete(localId)
      }
    },
    [orgId, patch]
  )

  /** Returns how many of the picked files did not fit into the limit. */
  const add = useCallback(
    (files: File[]): number => {
      const room = Math.max(0, MAX_PHOTOS - photos.length)
      const accepted = files.slice(0, room)
      let videos = photos.filter((p) => p.kind === 'video').length
      const next: DraftPhoto[] = accepted.map((file) => {
        const localId = `p${++counter.current}`
        const kind = isVideoFile(file) ? 'video' : 'image'
        let previewUrl = ''
        if (kind === 'image') {
          previewUrl = URL.createObjectURL(file)
          urls.current.add(previewUrl)
        }
        const problem =
          photoProblem(file) ?? (kind === 'video' && ++videos > MAX_VIDEOS ? 'videoLimit' : null)
        return problem
          ? { localId, kind, previewUrl, status: 'error', error: problem }
          : { localId, kind, previewUrl, status: 'uploading', progress: 0 }
      })
      setPhotos((prev) => [...prev, ...next])
      accepted.forEach((file, i) => {
        if (next[i].status !== 'uploading') return
        void (next[i].kind === 'video'
          ? uploadVideo(next[i].localId, file)
          : upload(next[i].localId, file))
      })
      return files.length - accepted.length
    },
    [photos, upload, uploadVideo]
  )

  const remove = useCallback(
    (localId: string) => {
      const job = running.current.get(localId)
      if (job) {
        job.signal.aborted = true
        if (job.uploadId && orgId) void apiClient.cancelPostVideo(orgId, job.uploadId)
      }
      setPhotos((prev) => {
        const gone = prev.find((p) => p.localId === localId)
        if (gone?.previewUrl) {
          URL.revokeObjectURL(gone.previewUrl)
          urls.current.delete(gone.previewUrl)
        }
        return prev.filter((p) => p.localId !== localId)
      })
    },
    [orgId]
  )

  const ready = photos.filter((p) => p.status === 'ready' && p.mediaId)
  return {
    photos,
    add,
    remove,
    mediaIds: ready.map((p) => p.mediaId as string),
    readyCount: ready.length,
    uploading: photos.some((p) => p.status === 'uploading'),
    hasErrors: photos.some((p) => p.status === 'error'),
  }
}
