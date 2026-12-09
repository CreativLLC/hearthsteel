#!/bin/bash
# Usage: assets-src/gen/queue-ui.sh name[:shape] ...   (shape: square|landscape|portrait; default square)
# Runs from project root, max 3 at once; prompt from assets-src/gen/<name>.prompt.txt; never overwrites an existing <name>.png.
cd "$(dirname "$0")/../.."
run(){ n="${1%%:*}"; s="square"; [[ "$1" == *:* ]] && s="${1#*:}"
  pr="$(cat assets-src/gen/$n.prompt.txt)"
  tools/gen-image.sh assets-src/gen/$n.png "$pr" "$s"
  echo "$(date +%T) $n exit=$?"; }
for a in "$@"; do
  while [ "$(jobs -rp | wc -l)" -ge 3 ]; do sleep 5; done
  run "$a" >> assets-src/gen/queue-ui.log 2>&1 &
done
wait; echo "$(date +%T) QUEUE DONE" >> assets-src/gen/queue-ui.log
