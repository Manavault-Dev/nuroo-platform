# ADR 0001: Shrink news videos on the server after upload

- **Status:** Accepted (option B), implemented in the PR that adds this file
- **Date:** 2026-12-09
- **Deciders:** CTO / founder
- **Related:** PR #161 (response size), PR #162 (black posters), PR #165 (backfill scripts)

## Context

Staff upload news videos straight from their phones. We store the file exactly as uploaded
(`orgs/{orgId}/posts/{mediaId}/video`) and stream it to parents with HTTP range requests.

In December 2026 parents of our first customer could not play videos ("endless loading").
The production logs and the stored files showed why:

- Phone originals are **HEVC, 1080p, 11-19 Mbit/s** (40-164 MB for 20-90 s), with the MP4 index
  (`moov`) at the end of the file. Playing one needs a steady 15+ Mbit/s link.
- Cloud Run drops a response above 32 MiB (fixed in #161).
- HEVC does not play on part of the Android phones.

We fixed the existing videos by hand: 12 videos went from 36-164 MB to 2-18 MB (720p H.264,
about 3 Mbit/s, index in front) with `scripts/transcodeVideos.ts`, and a parent's phone played
them at once. **New uploads are still stored as originals, so the problem returns with the next
post.** This ADR decides how new videos get the same treatment automatically.

### Constraints

- Children's videos: they must stay inside our Google project and private paths (no third
  party receives them without a legal review).
- No mobile app release may be needed (store review takes days; the app is not being changed).
  Parents' phones must keep working with the same URL and the same `bytes`/`mime` fields.
- Small team: whatever we add must be cheap to run and easy to understand.
- Volume today is small (assumed around 200 videos a month, 15-90 s each; to be measured).

## Decision drivers

1. Works for parents without an app update.
2. Safe: a failure must never lose or hide a video.
3. Low running cost and low operational load.
4. Same result as the one already proven on the AlphaKids videos.
5. Easy to replace later (the contract with the rest of the system stays small).

## Options considered

### A. Keep the manual scripts

Run `transcodeVideos.ts` per organization when someone complains. **Rejected:** parents see
the problem first; it depends on one person's laptop.

### B. Cloud Run Job with ffmpeg (recommended)

A separate container (ffmpeg + our `orgPosts.videoTranscode.ts`) runs as a Cloud Run Job per
video, started when the upload finishes. It does exactly what the script does.

- (+) The exact command is already proven on real files; one code path for old and new videos.
- (+) Everything stays in our project; full control of quality, rotation, HDR edge cases.
- (+) Cost is pennies: about 4 vCPU for ~40 s per video, roughly 0.003 USD, inside the free tier
  (240,000 vCPU-seconds a month) at today's volume.
- (-) We own a container with ffmpeg (security updates, memory and disk sizing: the Cloud Run
  filesystem is in memory, so a 200 MB source needs about 2-4 GiB).
- (-) We write the trigger, status and retry glue ourselves.

### C. Google Transcoder API

A managed service: we send a job (input and output in our bucket) and get the result.

- (+) Nothing to patch or size; scales without our involvement; stays inside our project.
- (+) Priced per minute of output: HD about 0.030 USD, SD about 0.015 USD
  ([pricing](https://cloud.google.com/transcoder/pricing)). At 200 videos of ~40 s this is
  about 2-4 USD a month. Whether a 720x1280 portrait output counts as HD or SD must be checked.
- (-) We have not verified it gives the same result (index in front, rotation, file size at
  our quality target); we would tune a job template instead of reusing a command that works.
- (-) The same glue (trigger, status, update `bytes`/`mime`) is still ours to write.

### D. Managed video platform (Mux, Cloudflare Stream, Bunny)

Upload once, get adaptive streaming (several qualities) and a CDN.

- (+) The best playback experience and no encoding code.
- (-) Children's videos would leave our project: needs a privacy and legal review, signed
  playback URLs and a new player path, which means an app change.
- (-) Recurring cost grows with minutes stored and delivered.
- **Not now.** The right step when we need adaptive quality or a CDN at scale.

### E. Compress on the uploader's device

Shrink in the browser or phone before upload.

- (-) Quality and success differ per device, drains the phone, and cannot cover videos already
  uploaded. **Rejected.**

## Decision

Choose **B, a Cloud Run Job with ffmpeg**, behind a small contract so it can be replaced by C
or D later without touching the app:

1. **Contract.** A video is ready when `<video>` is the light H.264 file and `bytes`/`mime` on the
   post and on `postMedia/{id}` describe it. Nothing else may depend on how it was made.
2. **Queue.** One document per video in `videoJobs` (`queued | running | done | failed`,
   server-only, nothing changes on the post or in the app).
3. **While processing, parents get the original.** It plays (slowly) and needs no app change.
   Nothing is hidden or blocked.
4. **Trigger.** The `finish` route queues the video (only when it is heavy or its length is
   unknown) and starts the job with no arguments. The job drains the whole queue, so a lost
   start request costs nothing: the next upload starts a run that also takes the leftovers.
   A job `running` for more than 20 minutes is taken back; after 3 attempts it is `failed`.
   Running it twice is safe: a video that has a `.original` is skipped.
5. **Safety.** The original is kept as `video.original`. A result that is not H.264 of the same
   length is rejected. A storage lifecycle rule deletes `*.original` after 30 days.
6. **Failure.** The status becomes `failed`, the original stays playable, and an error with
   the organization and media id goes to Sentry.

## Consequences

- New videos are about 5-10 times smaller and start in about a second on a normal connection.
- We take on a container image with ffmpeg and must keep it updated.
- Posts published in the first minute after upload serve the heavy original until the job ends.
- If volume grows 50-100 times or we need quality ladders, we revisit C or D (see below).

## How we will know it works

- Share of videos under 5 Mbit/s (target: above 95% within 10 minutes of upload).
- Time from upload to `ready` (target: under 3 minutes for a 60 s clip).
- Number of `failed` videos per week (alert on any).
- Parent-facing video errors in Cloud Run logs (the signal that started this ADR).

## Revisit when

- More than about 5,000 videos a month, or a request for several playback qualities.
- Playback problems remain that a single 720p file cannot solve.
- A legal review approves a third-party video platform.

## Open questions

- Measure the real duration and cost of one job on Cloud Run (the 0.003 USD figure is an estimate).
- The API starts the job with the service's own identity (the default Compute service account
  has the Editor role today, which includes starting jobs). When that role is narrowed, grant
  it Cloud Run Invoker on the job.
- Alert on `failed` queue entries (Sentry already receives every failure with the ids).
- A scheduled start (Cloud Scheduler) would also catch a queue left over when no new upload
  comes; not needed while uploads are frequent.
- How the staff web app should show "processing" in the post editor (no app change needed).
- Old videos are shrunk with `scripts/transcodeVideos.ts` (per organization); the same queue
  could take them later.

## Sources

- [Transcoder API pricing](https://cloud.google.com/transcoder/pricing)
- [Cloud Run pricing](https://cloud.google.com/run/pricing)
