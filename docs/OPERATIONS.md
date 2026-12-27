# Operations

What runs where, how it is deployed, how we know it is healthy, and what is still missing. Facts
here were read from production on 2026-12-11; update the date when you re-verify.

## Environments and data

| Environment | Backend                                                                    | Notes                                                                                               |
| ----------- | -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Production  | Cloud Run service `nuroo-backend`, project `nuroo-2`, region `us-central1` | Real customers                                                                                      |
| Staging     | Cloud Run service `nuroo-api-staging` (512Mi, up to 3 instances)           | Deployed from `development`. Check which Firestore it points to before running anything destructive |
| Local       | `npm --prefix backend run dev` on port 3101                                | Uses whatever Firebase credentials you configured                                                   |

Firebase project `nuroo-2` holds production data. **Test only in the test organization**
(`Цкцуку`, id `XwH3Mt4zZgvy7FY8mDAj`). The only customer today is a real centre; its data is never
used for tests or experiments.

## Backend service

Cloud Run `nuroo-backend`: 1 CPU, 512 MiB, concurrency 80, 1 to 10 instances, request timeout
300 s, startup CPU boost on. Minimum instances is 1 (set in `deploy-production.yml`, since 2026-12-11), so there is
always one warm instance and cold starts are rare. Container: Node 20 Alpine, non-root user, health check on `/health`.

Environment variables and secrets are set by the deploy workflow (`env_vars_update_strategy:
merge`). Secrets come from Secret Manager; their names (not values) are in
`.github/workflows/deploy-production.yml`.

## Deploys

- **Backend production**: push or merge to `main` runs `Deploy Production`: CI gate, change
  detection, Docker build, push to Artifact Registry, Cloud Run deploy, health check with retries.
  Only runs the backend step when backend files changed (or when started by hand).
- **Backend staging**: push to `development`.
- **Frontend**: Vercel builds from the branches; PRs get preview deployments.
- **Mobile app**: see [Mobile bug response](runbooks/mobile-bug-response.md).

Rollback and hotfix: [rollback-and-hotfix](runbooks/rollback-and-hotfix.md).

## Scheduled jobs (GitHub Actions)

| Workflow              | When             | What                                                                       |
| --------------------- | ---------------- | -------------------------------------------------------------------------- |
| `uptime-monitor`      | every 5 min      | Checks backend `/health` and the website; pings Slack                      |
| `video-probe`         | hourly           | Opens a video larger than 16 MiB as a parent would; pings Slack on failure |
| `trial-notifications` | scheduled        | Calls `POST /internal/cron/trial-notifications`                            |
| `billing-daily`       | scheduled        | Calls `POST /internal/cron/billing-daily`                                  |
| `booking-holds`       | scheduled        | Calls `POST /internal/cron/booking-holds`                                  |
| `firestore-indexes`   | on change, daily | Creates declared Firestore indexes missing in production (added in #175)   |

Cron endpoints authenticate with `CRON_SECRET`, not a user token.

### Booking reminders (Cloud Scheduler)

`POST /v1/internal/cron/booking-reminders` sends the reminders due 24 hours and 1 hour before a
confirmed booking. It has to run every 10 minutes, and GitHub's scheduler is too irregular for
that (the hourly `booking-holds` job really runs every few hours), so Cloud Scheduler calls it.

Set it up once, after the backend with the endpoint is deployed. The secret is read straight
into the job, which keeps a copy of it: rotate both together.

```bash
gcloud services enable cloudscheduler.googleapis.com --project nuroo-2
gcloud scheduler jobs create http booking-reminders --project nuroo-2 --location us-central1 \
  --schedule "*/10 * * * *" --http-method POST --attempt-deadline 300s \
  --uri "https://nuroo-backend-872609122621.us-central1.run.app/v1/internal/cron/booking-reminders" \
  --message-body "{}" \
  --headers "Content-Type=application/json,x-cron-secret=$(gcloud secrets versions access latest --secret=CRON_SECRET --project nuroo-2)"
```

To see what it would send without sending anything, call the same address with `?dryRun=1`.

## Monitoring and alerts

- **Sentry**: errors from the web app, the backend and the mobile app.
- **Cloud Monitoring policies** (project `nuroo-2`): API memory almost full; API server errors
  (5xx); API health check failing; video playback errors for parents; video shrink job failures.
- **Synthetic probe**: `video-probe` uses a probe parent in the test organization (a child, a post
  and a 27 MB video named "Video probe (do not delete)"). Deleting them breaks the probe.
- **Logs**: `gcloud logging read` on `resource.type="cloud_run_revision"`; examples in the
  [incident runbook](runbooks/incident-response.md#where-to-look).

## Data stores

| Store         | Setting                                                                                                                                                                                                                                                                                                  |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Firestore     | Native mode, location `nam5`. Point-in-time recovery on (7 days), daily backup kept 7 days, delete protection on (all since 2026-12-11). Restore: [firestore-restore](runbooks/firestore-restore.md)                                                                                                     |
| Cloud Storage | Bucket `nuroo-2.firebasestorage.app`, `us-central1`. Object versioning on since 2026-12-11: old versions of overwritten or deleted files are kept 30 days (2 days for videos and `.original` files); soft delete 7 days. Restore: [firestore-restore](runbooks/firestore-restore.md#cloud-storage-files) |

## Known gaps (2026-12-11)

These are real risks that are not fixed yet. Fix them, then remove the line.

- All data is in the United States while users are in Central Asia (latency, and a legal question
  about data residency that needs a lawyer's answer).
- Rate limits and several caches are per instance memory, so they weaken as instances multiply.
- The mobile app has no over-the-air update mechanism.
- Staging environment parity has not been verified.
