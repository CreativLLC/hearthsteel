#!/bin/bash
# Screenshot wrapper. ALWAYS use this instead of calling shot.mjs directly.
# Usage: tools/shot.sh <shot-name|url> <out.png> [extra shot.mjs args, e.g. --q high --w 1920 --h 1080]
#   shot-name -> http://127.0.0.1:5173/?shot=<name>
# It (a) starts the shared dev server if needed, (b) holds an exclusive lock so only ONE
# browser runs at a time across all helpers, (c) checks free VRAM and adds --soft if LOW.
set -u
cd "$(dirname "$0")/.." || exit 1
[ $# -ge 2 ] || { echo "usage: tools/shot.sh <shot-name|url> <out.png> [shot.mjs args]"; exit 2; }
target=$1; out=$2; shift 2
case "$target" in
  http*) url=$target ;;
  *) url="http://127.0.0.1:5173/?shot=$target" ;;
esac
extra=()
# --q <preset> appends &q= to the url; everything else goes to shot.mjs
while [ $# -gt 0 ]; do
  if [ "$1" = "--q" ] && [ $# -ge 2 ]; then
    case "$url" in *\?*) url="$url&q=$2" ;; *) url="$url?q=$2" ;; esac
    shift 2
  else
    extra+=("$1"); shift
  fi
done
mkdir -p shots "$(dirname "$out")"
tools/dev.sh start >/dev/null || { echo '{"error":"dev server failed to start"}'; exit 1; }
exec 8>shots/.browser.lock
flock -w 600 8 || { echo '{"error":"timed out waiting for the browser lock"}'; exit 1; }
soft=()
if tools/vram.sh | grep -q LOW; then soft=(--soft); echo "VRAM LOW: using software renderer" >&2; fi
node tools/shot.mjs "$url" "$out" "${soft[@]}" "${extra[@]}"
