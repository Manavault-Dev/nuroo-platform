#!/usr/bin/env python3
"""Creates the Firestore composite indexes that firestore.indexes.json declares but production lacks.

Why: the file was never deployed, so queries that need an index (for example the unread
notifications tab) failed in production with HTTP 500. This only ever CREATES indexes:
it never deletes or changes one, so it is safe to run again and again.

Usage: sync-firestore-indexes.py [--apply] [--project nuroo-2] [--file firestore.indexes.json]
Without --apply it only prints what is missing. Exit code 1 when something is missing and
could not be created (or, without --apply, when anything is missing).
"""
import argparse
import json
import subprocess
import sys


def key(group, scope, fields):
    return (
        group,
        scope.upper(),
        tuple(
            (f["fieldPath"], (f.get("order") or f.get("arrayConfig")).upper())
            for f in fields
            if f["fieldPath"] != "__name__"
        ),
    )


def gcloud(args):
    return subprocess.run(["gcloud", *args], capture_output=True, text=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--apply", action="store_true")
    ap.add_argument("--project", default="nuroo-2")
    ap.add_argument("--file", default="firestore.indexes.json")
    a = ap.parse_args()

    if not a.project.strip():
        print("No Google Cloud project given (--project is empty).")
        return 1

    declared = json.load(open(a.file))["indexes"]
    listed = gcloud(["firestore", "indexes", "composite", "list", "--project", a.project, "--format=json"])
    if listed.returncode != 0:
        print("Could not list indexes:", listed.stderr.strip())
        return 1
    existing = {
        key(i["name"].split("/collectionGroups/")[1].split("/")[0], i["queryScope"], i["fields"])
        for i in json.loads(listed.stdout or "[]")
    }

    missing = [i for i in declared if key(i["collectionGroup"], i["queryScope"], i["fields"]) not in existing]
    print(f"declared {len(declared)}, in production {len(existing)}, missing {len(missing)}")
    failed = 0
    for i in missing:
        desc = f'{i["collectionGroup"]} [{", ".join(f["fieldPath"] for f in i["fields"])}]'
        if not a.apply:
            print("  missing:", desc)
            continue
        cmd = [
            "firestore", "indexes", "composite", "create",
            f'--collection-group={i["collectionGroup"]}',
            f'--query-scope={i["queryScope"].lower().replace("_", "-")}',
            "--database=(default)", f"--project={a.project}", "--async", "--quiet",
        ]
        for f in i["fields"]:
            if f.get("order"):
                cmd.append(f'--field-config=field-path={f["fieldPath"]},order={f["order"].lower()}')
            else:
                cmd.append(f'--field-config=field-path={f["fieldPath"]},array-config={f["arrayConfig"].lower()}')
        done = gcloud(cmd)
        if done.returncode == 0:
            print("  creating:", desc)
        else:
            failed += 1
            print("  FAILED:", desc, "|", done.stderr.strip().splitlines()[-1] if done.stderr.strip() else "")
    if a.apply:
        return 1 if failed else 0
    return 1 if missing else 0


if __name__ == "__main__":
    sys.exit(main())
