# Onboarding

Read this first. It takes a new engineer from "I have the repository" to "I shipped a change and
I know what to do when something breaks". Nobody is expected to know the whole system in week one.

## What Nuroo is

A platform for child-development centres in Central Asia. Centres (organizations) manage children,
specialists, schedules, attendance, payments and news for parents. Parents use the separate mobile
app. See [Glossary](GLOSSARY.md) for the words used below.

| Part                                    | Repository                 | Where it runs                      |
| --------------------------------------- | -------------------------- | ---------------------------------- |
| Public site and B2B workspace (Next.js) | `nuroo-platform`           | Vercel                             |
| REST API (Fastify)                      | `nuroo-platform/backend`   | Google Cloud Run (`nuroo-backend`) |
| Parent and specialist mobile app (Expo) | `nuroo-app`                | App Store, Google Play             |
| Data, auth, files                       | Firebase project `nuroo-2` | Firestore, Auth, Cloud Storage     |

## Day 1: get it running

1. Follow the local setup in the [project README](../README.md). Fill the Firebase placeholders;
   never commit `.env` files.
2. Start the backend and the frontend; open Swagger at `http://localhost:3101/docs`.
3. Run the tests once so you know what green looks like: see [Testing](TESTING.md).
4. Never point a local run at customer data. Use the test organization (see
   [Operations](OPERATIONS.md#environments-and-data)).

## Week 1: read in this order

1. [Architecture](ARCHITECTURE.md): boundaries, domains, authorization model.
2. [Workflow](WORKFLOW.md): how a change goes from a branch to production.
3. [Operations](OPERATIONS.md): what runs where, alerts, known gaps.
4. [Runbooks](runbooks/): what to do when something breaks. Read the
   [video playback](runbooks/video.md) one; it explains most of the system's moving parts.
5. [Postmortems](postmortems/): real failures and what they taught us. They are the fastest way to
   learn where this system is fragile.
6. [ADRs](adr/): why important decisions were made.

## Your first week of work

- Ship one small change end to end (a fix or a test) following [Workflow](WORKFLOW.md).
- Pick one domain from [Architecture](ARCHITECTURE.md) and read its routes and tests top to
  bottom. Write down what surprised you; those notes become documentation fixes.
- Shadow one deploy and one alert. Know how to roll back before you need to
  ([Rollback](runbooks/rollback-and-hotfix.md)).

## Rules that protect customers

- Production data belongs to real centres. Test only in the test organization.
- Secrets live in GitHub secrets and Secret Manager, never in code, chat or docs.
- A change you cannot explain is a change you do not merge: see the review questions in
  [Workflow](WORKFLOW.md#review-questions).
- When unsure whether something is safe to run in production, ask first.

## Who to ask

Ownership is by domain; see "Code Ownership" in [Architecture](ARCHITECTURE.md). For production
incidents follow [Incident response](runbooks/incident-response.md).
