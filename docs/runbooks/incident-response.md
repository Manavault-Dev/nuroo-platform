# Runbook: incident response

An incident is anything where customers (parents, specialists, centre admins) cannot do what they
need, or where their data is at risk.

## Severity

| Level | Meaning                                                  | Example                                         | Target                |
| ----- | -------------------------------------------------------- | ----------------------------------------------- | --------------------- |
| 1     | Data loss or exposure, or the whole product is down      | Firestore data deleted, login down for everyone | Start now, all hands  |
| 2     | A core function is broken for many users                 | Videos do not play for parents                  | Mitigate within hours |
| 3     | A function is broken for a few users or has a workaround | A single tab returns an error                   | Fix within days       |

## Steps

1. **Acknowledge.** Say in the team channel that you are looking at it, and who leads.
2. **Assess.** Who is affected, since when, how many? Sentry, Cloud Run logs, the alerts, the
   probe. Is it a recent deploy? (`gcloud run revisions list`.)
3. **Mitigate before you fix.** Pick the fastest lever that stops the pain:
   - roll back the last deploy ([rollback](rollback-and-hotfix.md)),
   - change the server so existing app versions work (the best lever for mobile bugs),
   - switch a feature off or show the maintenance screen through the app remote config,
   - for mobile-only bugs see [mobile bug response](mobile-bug-response.md).
4. **Communicate.** Tell affected centres what is wrong and when you expect it fixed; silence costs
   more trust than the bug. Update when something changes.
5. **Fix and verify** with real traffic, not only tests.
6. **Postmortem** within 3 working days for severity 1 and 2: copy the
   [template](../postmortems/README.md).

## Where to look

```bash
# Errors and warnings in the last hour
gcloud logging read 'resource.type="cloud_run_revision" AND resource.labels.service_name="nuroo-backend" AND severity>=WARNING' \
  --project nuroo-2 --freshness=1h --limit 50 --format='value(timestamp,severity,httpRequest.status,httpRequest.requestUrl)'

# Which revision is serving, and since when
gcloud run services describe nuroo-backend --region us-central1 --project nuroo-2 \
  --format='value(status.latestReadyRevisionName,status.traffic)'

# Missing Firestore index? Look for FAILED_PRECONDITION or "requires an index" on a 500.
gcloud firestore indexes composite list --project nuroo-2
```

Also: Sentry issues for the release, the GitHub Actions runs of `Deploy Production`, `Uptime Monitor`
and `Video Probe`.

## Do not

- Run scripts against production data without a dry run first.
- Touch the real customer's data to "test" a fix.
- Edit production state by hand and forget to put it in code (indexes, settings, rules, secrets).
- Blame a person in the postmortem; look for the missing safeguard.
