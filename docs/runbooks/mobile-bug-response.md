# Runbook: a bug in the mobile app

A fix in the stores takes days (build, review, rollout) and users update slowly. So the response is
built from levers ordered by speed. Use the fastest one that stops the pain.

## Levers, fastest first

1. **Change the server (minutes).** Make the API do what existing app versions can handle. This is
   how the December 2026 video bug was mitigated. It only works if the server stays tolerant of old
   clients (see [Workflow](../WORKFLOW.md#api-compatibility)).
2. **App remote config (minutes).** The app reads `maintenance`, `forceUpdate` and `features` from
   a remote config document (`nuroo-app/domains/appConfig`):
   - `maintenance`: show a maintenance screen (per platform, with a bypass list of user ids).
   - `features`: switch a whole feature off (`booking`, `aiTasks`, `cohorts`, `courses`,
     `calendarSync`, `billing`, `askNuroo`, `progressTracking`).
     A flag only helps if the feature was behind it **before** the bug shipped; old builds cannot learn
     about a new flag. New risky features must ship behind a flag.
3. **Over-the-air update (minutes): not available yet.** `expo-updates` is not installed, so
   JavaScript fixes cannot bypass the stores. Adding it needs one store release; afterwards JS-only
   fixes can ship without review, with a channel and one-command rollback. Native changes always need
   a store build.
4. **Force update (hours/days).** Raise `forceUpdate.<platform>.minVersion` so old versions show an
   "update the app" screen. Only after the fixed build is live in the stores.
5. **New store build (days).** Use expedited review for the App Store when the bug is critical, a
   staged rollout on Google Play, then `minVersion`.

## Builds

- Production release: the `Release` workflow in `nuroo-app` runs only by hand; it builds both
  platforms and submits them. Never merge to `main` expecting nothing to happen; it used to publish
  automatically.
- Cloud builds use the Expo (EAS) monthly quota. When it runs out new builds are blocked until the
  billing period resets (the free plan resets on the 1st). Preview builds run on demand (label
  `preview` on a PR, or manually); see the app's `preview.yml`.
- Local builds work without quota (`eas build --local`) but do not receive EAS secret variables.
  Provide the public Firebase configuration through your own environment, and never print it.

## When a bug is live

1. Measure: Sentry (release, platform), logs, how many users.
2. Pick the fastest lever above. Often: change the server first.
3. Tell the affected centres what to do meanwhile (for example "restart the app").
4. Ship the real fix in the next build, add a test, record it in a [postmortem](../postmortems/).

## Prevent

- New risky features behind a flag.
- Every async action has success, error and timeout states, and errors reach Sentry.
- Test on a real device, not only in the simulator.
- Fetch auth tokens when you use them; do not cache them for hours.
