#!/bin/bash
# Usage: scripts/ig-reel-upload.sh <post-dir-name> [share]  - without "share" it rehearses up to the share button.
set -euo pipefail
cd "$(dirname "$0")/.."
NAME=$1; PORT=47813; W=.work; mkdir -p $W
python3 -I -m http.server $PORT --bind 127.0.0.1 --directory "posts/$NAME/reel" >/dev/null 2>&1 &
SRV=$!
trap 'kill $SRV 2>/dev/null' EXIT
sleep 1
node scripts/ig-reel-script.mjs "$NAME" $PORT "$W/ig_reel_$NAME.js"
PRE=""; [ "${2:-}" = "share" ] && PRE="globalThis.DO_SHARE = true;"
aside repl --account u1 "$PRE
$(cat "$W/ig_reel_$NAME.js")" > "$W/ig_reel_$NAME.out" 2>&1 || true
grep '^EDITSHOT' "$W/ig_reel_$NAME.out" | cut -d' ' -f2 | base64 -d > "$W/ig_reel_edit.jpg" 2>/dev/null || true
grep -E 'CHECK|SHARED|PERMALINK|Error' "$W/ig_reel_$NAME.out" || true
