# Runbook: restore Firestore data

Firestore holds all customer data. Since 2026-12-11 it has three safeguards:

- **Point-in-time recovery (PITR)**: the database can be read as it was at any minute in the last 7
  days.
- **Daily backup**: a schedule creates one backup a day and keeps it for 7 days.
- **Delete protection**: the database itself cannot be deleted until protection is turned off.

Nothing is restored in place. Both methods create a **new** database; you then copy back only what is
needed. Never overwrite the live database blindly.

## When to use

A script or a person deleted or corrupted data, or a bad deploy wrote wrong values. Stop the cause
first (roll back the deploy, stop the script: [rollback](rollback-and-hotfix.md)) so it does not
damage the restored data again.

## Option 1: point in time (preferred, minute precision)

Pick a time just before the damage, in UTC, within the last 7 days.

```bash
gcloud firestore databases clone \
  --source-database='(default)' \
  --snapshot-time=2026-12-11T09:00:00Z \
  --destination-database=restore-20261211 \
  --project nuroo-2
```

## Option 2: from a daily backup

```bash
gcloud firestore backups list --project nuroo-2
gcloud firestore databases restore \
  --source-backup=projects/nuroo-2/locations/<LOCATION>/backups/<BACKUP_ID> \
  --destination-database=restore-20261211 \
  --project nuroo-2
```

## After the new database exists

1. Inspect it (Firebase console, or a read-only script pointed at `restore-20261211`). Confirm it holds
   the data you need.
2. Copy only the damaged documents or collections back into `(default)` with a reviewed script
   (dry run first; log what it changes). Do not rewrite everything.
3. Verify in the product and with a test organization.
4. Delete the restored database when finished (it costs storage), after confirming nothing else needs it.

## Check that it works

A backup that has never been restored is a hope, not a backup. Once a quarter: clone to a temporary
database, read a few known documents from it, delete it. Record the date here.

- Last restore test: not yet done (backups enabled 2026-12-11).

## Limits

- Recovery window is 7 days. Older damage cannot be undone from these.
- Cloud Storage files (photos, videos) are not part of Firestore backups: they have a 7 day
  soft delete only ([Operations](../OPERATIONS.md)).
