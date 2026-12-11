# Workflow: from idea to production

## Branches

- `main` is production. Pushing to it deploys the backend (see [Operations](OPERATIONS.md#deploys)).
- `development` is the integration branch and deploys to staging.
- Work happens on short-lived branches cut from `development`: `feat/...`, `fix/...`, `ci/...`,
  `docs/...`.

## Changes

1. Branch from `development`.
2. Commit with a one-line conventional message (`fix(video): ...`). Keep it under 100 characters.
   The commit hook runs lint-staged (Prettier, ESLint).
3. Open a pull request **into `development`**, never straight into `main`. The PR title must follow
   the same convention (the `PR Title` check enforces it). Fill in the PR template: what, why, how
   it was tested.
4. CI must be green: lint, type check, unit tests, build, E2E smoke, backend checks, PR size.
5. Merge into `development`. Staging deploys.
6. Release: open a "development to main" pull request and merge it. Production deploys from `main`.

Do not stack unrelated changes in one PR. Smaller changes are easier to review and to roll back.

## Review questions

Before approving or merging, you must be able to answer:

1. What changed, in one sentence?
2. What can break, and for whom (parents, specialists, org admins)?
3. How will we notice if it breaks? (alert, probe, Sentry, a log line)
4. How do we undo it? (revert, rollback, feature flag)

Extra care when a change touches: authorization, money, data migrations, public API shapes,
anything the mobile app calls (old app versions stay installed for months).

## API compatibility

The mobile app calls this API directly and users update slowly. A response shape, route or
validation rule that an old app version relies on must keep working. Add fields; do not remove or
rename them. A server limit is a contract with every client: test it with the real client, not
only with unit tests (see the [video postmortem](postmortems/2026-12-parents-cannot-play-videos.md)).

## Things that live outside the code

Firestore indexes, security rules, Cloud Run settings, secrets and alert policies are production
state. If a change needs one, it ships in the same PR or the PR says exactly what to do and who does
it. "Declared in the repository" is not "deployed": 14 declared indexes were missing in production
until December 2026.

## Hotfixes

Fix first, record second:

1. Mitigate (see [Incident response](runbooks/incident-response.md)).
2. Ship the smallest fix. If you deploy by hand, open the PR **the same day** so `main` does not
   forget it; otherwise the next normal deploy reverts the fix.
3. Write a postmortem for anything customers noticed.

## Definition of done

Merged, deployed, observed (you looked at logs or alerts after the deploy), documented where
behaviour changed.
