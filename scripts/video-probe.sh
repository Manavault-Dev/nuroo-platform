#!/usr/bin/env bash
# Opens a news video the way a parent's iPhone does and checks the answer.
#
# The iPhone player asks for bytes=0-1, then for the whole file (bytes=0-<size-1>), and
# treats any shorter answer as an error: the parent sees a spinner for ever. Parents
# complained about exactly this, so this check signs in as a probe parent of the test
# organization and asks for a video larger than 16 MiB, every time.
#
# Needs: FIREBASE_WEB_API_KEY, PROBE_EMAIL, PROBE_PASSWORD. Optional: API_BASE, PROBE_ORG,
# PROBE_POST, PROBE_MEDIA. Prints one line; on failure exits 1 and writes the reason to
# $GITHUB_OUTPUT as `reason` when that file is set.
set -u

API_BASE="${API_BASE:-https://nuroo-backend-872609122621.us-central1.run.app}"
ORG="${PROBE_ORG:-XwH3Mt4zZgvy7FY8mDAj}"
POST="${PROBE_POST:-video-probe-post}"
MEDIA="${PROBE_MEDIA:-video-probe-media}"
MIN_BYTES=$((16 * 1024 * 1024)) # the fixture must stay above the old 16 MiB cap
MAX_SECONDS=90

fail() {
  echo "VIDEO PROBE FAILED: $1"
  [ -n "${GITHUB_OUTPUT:-}" ] && echo "reason=$1" >>"$GITHUB_OUTPUT"
  exit 1
}

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

signin="$(curl -s --max-time 20 "https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${FIREBASE_WEB_API_KEY}" \
  -H 'Content-Type: application/json' \
  -d "$(python3 -c 'import json,os; print(json.dumps({"email": os.environ["PROBE_EMAIL"], "password": os.environ["PROBE_PASSWORD"], "returnSecureToken": True}))')")"
token="$(printf '%s' "$signin" | python3 -c 'import json,sys; print(json.load(sys.stdin).get("idToken",""))' 2>/dev/null)"
[ -n "$token" ] || fail "the probe parent could not sign in"

url="${API_BASE}/v1/orgs/${ORG}/parent/feed/${POST}/media/${MEDIA}?size=video"

# 1. the probe request the player sends first
probe_status="$(curl -s -o /dev/null -D "$tmp/h1" -w '%{http_code}' --max-time 30 -H "Authorization: Bearer ${token}" -H 'Range: bytes=0-1' "$url")"
[ "$probe_status" = "206" ] || fail "probe request (bytes=0-1) answered HTTP ${probe_status}, expected 206"
total="$(grep -i '^content-range:' "$tmp/h1" | tr -d '\r' | sed -E 's#.*/([0-9]+)$#\1#')"
case "$total" in '' | *[!0-9]*) fail "probe answer has no total size in Content-Range" ;; esac
[ "$total" -gt "$MIN_BYTES" ] || fail "the probe video is only ${total} bytes: it must stay above 16 MiB to catch truncation"

# 2. the request for the whole file
last=$((total - 1))
read -r status got seconds < <(curl -s -o /dev/null -D "$tmp/h2" -w '%{http_code} %{size_download} %{time_total}\n' --max-time "$MAX_SECONDS" \
  -H "Authorization: Bearer ${token}" -H "Range: bytes=0-${last}" "$url" || echo "000 0 0")
range="$(grep -i '^content-range:' "$tmp/h2" | tr -d '\r' | sed -E 's#^[^:]+: *##')"

[ "$status" = "206" ] || fail "full-file request answered HTTP ${status}, expected 206 (the file did not load within ${MAX_SECONDS}s?)"
[ "$range" = "bytes 0-${last}/${total}" ] || fail "answer was cut short: Content-Range '${range}', expected 'bytes 0-${last}/${total}'"
[ "$got" = "$total" ] || fail "downloaded ${got} bytes of ${total}"

echo "video probe ok: ${total} bytes in ${seconds}s"
