# Runbook: news videos

How a video gets from a specialist's phone to a parent's phone, and how to diagnose it when a parent
says "it does not load". Code: `backend/src/domains/orgPosts/orgPosts.video*.ts`.

## Path of a video

1. **Upload** (staff app or web): chunked upload through
   `POST /orgs/:orgId/posts/video` (start), `POST .../video/:uploadId/chunks/:index` (8 MiB chunks)
   and `POST .../video/:uploadId/finish`. Limits: 200 MiB, 15 minutes, 3 videos per post.
2. **Storage**: the file is stored at `orgs/{orgId}/posts/{mediaId}/video` in Cloud Storage. A
   poster frame is made for the feed.
3. **Shrink** (only when needed): if the bitrate is above 5 Mbit/s (`SHRINK_ABOVE_BITS_PER_SECOND`)
   or the duration is unknown, `finish` queues a job `videoJobs/{orgId}__{mediaId}`. The Cloud Run
   Job `nuroo-video-shrink` (4 CPU, 4 GiB, ffmpeg) re-encodes to 720p H.264 at about 3 Mbit/s with
   fast start, keeps the original next to it as `.original`, and updates `bytes` and `mime`.
   Decision record: [ADR 0001](../adr/0001-shrink-new-videos-on-upload.md).
4. **Playback**: parents' app requests
   `GET /orgs/:orgId/parent/feed/:postId/media/:mediaId?size=video` with a Bearer token and a
   `Range` header. The backend checks that the parent is connected and the post is meant for them,
   then streams the requested range from storage.

## Rules the serving code must keep

These came from a real incident ([postmortem](../postmortems/2026-12-parents-cannot-play-videos.md)).

- **Never answer a range request with fewer bytes than asked.** The iPhone player asks for
  `bytes=0-<size-1>` and treats a shorter answer as an error: the parent sees a spinner for ever.
- Cloud Run drops responses that declare a length above 32 MiB, so `Content-Length` is declared only
  up to 30 MiB (`MAX_DECLARED_LENGTH_BYTES`); larger answers go out chunked. Chunked answers above
  32 MiB through Cloud Run have **not** been tested in production (no such file exists).
- The request timeout is 300 s so a 25 MB file can finish on a slow phone.

## Diagnose "a parent cannot play a video"

1. Find the request in the logs (replace the media id prefix):

```bash
gcloud logging read 'resource.type="cloud_run_revision" AND resource.labels.service_name="nuroo-backend" AND httpRequest.requestUrl:"size=video"' \
  --project nuroo-2 --freshness=2h --limit 50 \
  --format='value(timestamp,httpRequest.status,httpRequest.responseSize,httpRequest.requestUrl)'
```

2. Read the statuses:
   - `206` with a size close to the whole file: the server is fine; suspect the app or the network.
   - `206` repeated many times with the same truncated size: the truncation bug is back.
   - `401`: the app sent an expired token (the app must fetch a fresh token for every attempt).
   - `403` / `404`: the parent is not connected to the org or the post is not for them.
   - `500`: read the error line in the logs for that time.
3. Check `Video: playback errors for parents` and the `video-probe` workflow. A red probe means the
   serving path is broken for large files.
4. Check the shrink queue: `videoJobs` documents stuck in `queued`/`failed`, and the alert
   `Video shrink job: failures`.
5. In the mobile app, failures are reported to Sentry as `news video did not play` (tag
   `feature:news_video`, no URLs or names).

## The probe

`scripts/video-probe.sh` signs in as a probe parent of the test organization and requests the
27 MB probe video the way the iPhone player does, then checks `206`, the full `Content-Range` and
all bytes. It must keep a video larger than 16 MiB. Do not delete the probe parent, child, post or
its secrets (`VIDEO_PROBE_PASSWORD`, `FIREBASE_WEB_API_KEY`).

## Known limits

- Every video passes through the backend; there is no CDN. The planned direction is a managed
  video service or direct storage delivery, pending the data-residency answer from legal.
- Videos uploaded before the shrink pipeline are served as they are.
