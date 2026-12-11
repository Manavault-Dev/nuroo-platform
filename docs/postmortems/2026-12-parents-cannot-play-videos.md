# Parents could not play news videos (December 2026)

Status: mitigated and fixed in production; some actions open. Severity: 2.
Period: from 2026-12-08 (intermittent errors) to 2026-12-10 10:58 UTC (fix deployed).

## Summary

Parents using iPhones saw a spinner for ever when they opened news videos larger than 16 MiB, and
earlier saw outright server errors. The cause was a server-side safety limit that cut every video
answer to 16 MiB; the iPhone player treats a shorter answer than requested as an error. The mobile
app did not handle that error, so nothing told the parent or us. Parents complained; we found out
from them.

## Impact

- Parents of the one customer centre could not watch their children's videos for about a day, after
  a day of server errors before that. One 25.6 MB video had about 24 failed opens in 24 hours.
- Videos under 16 MiB played normally.
- No data was lost or exposed.

## Timeline (UTC)

- 2026-12-08 ~13:00: parent video requests from iPhones start returning HTTP 500 (174 until
  ~14:00 on 12-09). Cause: Cloud Run dropped responses that declared a length above 32 MiB.
- 2026-12-09 15:15: a fix caps every video answer at 16 MiB (revision 99). The 500s stop, and
  videos larger than 16 MiB start failing silently on iPhones.
- 2026-12-10: parents complain again. Server logs look healthy (only `206` answers).
- 2026-12-10: the failure is reproduced with a real AVPlayer: with the cap the player fails after
  0.5 s; without the cap it plays to the end, with or without a declared length.
- 2026-12-10 10:58: fix deployed by hand (revision `nuroo-backend-00102-vss`). 11:08: a real
  parent request for the 25 MB video receives the full range.
- 2026-12-10: a second cause is found: the app takes its auth token once when the feed opens and
  reuses it for hours; after about an hour the player gets `401`.
- 2026-12-11: the server fix reaches `main` through the normal pipeline (revision
  `nuroo-backend-00103-l8t`).

## Root causes

1. **A protective limit that broke the client contract.** The 16 MiB cap was never tested with the
   real iPhone player.
2. **Silent failure in the app.** A player error left the poster and a spinner on screen and sent
   nothing to Sentry.
3. **We measured the server, not the user.** Healthy `200`/`206` responses hid that playback was
   failing.
4. **Big videos reached parents untouched.** The shrink pipeline had been built but had never run in
   production.
5. **Stale auth token** held in the app for hours.
6. **Heavy files go through the application server.** No CDN, one CPU, hard platform limits.

## What went well

- Production logs were enough to reproduce the signature (probe + two identical truncated answers).
- Rollback and hotfix levers existed; the fix was live in minutes once the cause was known.
- The real-client experiment ended the guessing.

## What went badly

- Detection came from parent complaints.
- The first fix traded one failure for another without client testing.
- The hotfix existed only in production for a while, until its PR was merged.

## Action items

| Action                                                                                       | Status                                                   |
| -------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| Send the full requested range; declare length only up to 30 MiB; request timeout 300 s       | Done (#172)                                              |
| Hourly probe that plays a 27 MB video as a parent, alerting Slack                            | Done (#172)                                              |
| Alert on playback errors for parents                                                         | Done                                                     |
| Retry UI, error and timeout handling, Sentry reports, fresh token per attempt in the app     | PR open in `nuroo-app` (#113), ships with the next build |
| Sweep that queues heavy un-shrunk videos for the shrink job                                  | Open                                                     |
| Decide on a managed video service or direct storage delivery (data-residency question first) | Open                                                     |
| Over-the-air updates for the mobile app                                                      | Open                                                     |

## Lessons

- Every limit is a contract with the client; test it with the real client.
- Every asynchronous action needs success, error and timeout paths, and errors must be reported.
- Monitor what the user experiences, not only whether the server answers.
- Code that has never run in production is not a feature; run it end to end.
- Do not move large files through the application server.
- A hand-made production fix needs its pull request the same day.
