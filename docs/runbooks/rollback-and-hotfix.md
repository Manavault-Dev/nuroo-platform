# Runbook: rollback and hotfix

Use when a deploy broke production, or when production needs a fix faster than the normal flow.

## Decide

| Situation                              | Do                                                |
| -------------------------------------- | ------------------------------------------------- |
| The latest deploy is clearly the cause | Roll back (below), then investigate               |
| A bug existed before and needs a fix   | Hotfix                                            |
| Only the mobile app is wrong           | See [mobile bug response](mobile-bug-response.md) |

## Roll back the backend

Cloud Run keeps every revision. Sending traffic back takes seconds and changes no data.

```bash
gcloud run revisions list --service nuroo-backend --region us-central1 --project nuroo-2 --limit 5
gcloud run services update-traffic nuroo-backend --to-revisions <GOOD_REVISION>=100 \
  --region us-central1 --project nuroo-2
curl -s -o /dev/null -w "%{http_code}\n" https://nuroo-backend-872609122621.us-central1.run.app/health
```

Then watch the 5xx alert and the logs for a few minutes. A rollback does not undo data written by the
bad version or a schema/index change; check those separately.

Remember: the next deploy from `main` redeploys the bad code unless you revert it in git.

## Hotfix through the pipeline (preferred)

1. Branch from `development`, make the smallest fix, add a test that fails without it.
2. PR into `development`, merge when green.
3. "development to main" PR, merge; `Deploy Production` ships it (about 10 minutes).

## Hotfix by hand (only when minutes matter)

Used on 2026-12-10 for the video bug. It skips CI and review, so:

1. Build from **exactly the commit running in production** plus only the fix, never from a branch with
   unrelated work: `GIT_SHA` in the Cloud Run revision tells you the commit.
2. Run the full backend tests on that tree first.
3. Build the image with Cloud Build and deploy it, keeping all settings:

```bash
gcloud builds submit backend --project nuroo-2 --region us-central1 \
  --tag us-central1-docker.pkg.dev/nuroo-2/nuroo/nuroo-backend:<TAG>
gcloud run deploy nuroo-backend --image us-central1-docker.pkg.dev/nuroo-2/nuroo/nuroo-backend:<TAG> \
  --region us-central1 --project nuroo-2
```

4. Note the previous revision name first so you can roll back.
5. Open the PR with the same change **the same day**. Until it is merged, the fix exists only in
   production and a normal deploy from `main` would remove it.

## After

Verify with real traffic (logs, the probe, a test device), write the postmortem if customers were
affected, and fix what let it through.
