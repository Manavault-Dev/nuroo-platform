# Postmortems

Blameless write-ups of incidents customers noticed. The goal is to find the missing safeguard, not
the person. Write one within 3 working days of a severity 1 or 2 incident
([incident response](../runbooks/incident-response.md)).

## Index

| Date    | Title                                                                       | Severity |
| ------- | --------------------------------------------------------------------------- | -------- |
| 2026-12 | [Parents could not play news videos](2026-12-parents-cannot-play-videos.md) | 2        |

## Template

File name: `YYYY-MM-short-title.md`.

```markdown
# Title

Status, severity, authors, date of incident.

## Summary

Two or three sentences: what broke, for whom, how long.

## Impact

Who was affected and how (numbers where we have them).

## Timeline

UTC times: start, detection, each action, resolution.

## Root causes

What had to be true for this to happen. Several causes are normal.

## What went well / what went badly

## Action items

Each one has an owner and a status (done / open). Prefer actions that remove the cause over
"be more careful".

## Lessons
```
