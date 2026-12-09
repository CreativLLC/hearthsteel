#!/bin/bash
# Usage: assets-src/gen/queue.sh name[:ref.png] ...   (runs from project root, max 3 at once)
cd "$(dirname "$0")/../.."
run(){ n="${1%%:*}"; r=""; [[ "$1" == *:* ]] && r="${1#*:}"
  pr="$(cat assets-src/gen/$n.prompt.txt)"
  if [ -n "$r" ]; then pr="$pr Use the attached reference picture ONLY for color palette and painterly style of the material; do not draw any of its scene, objects or lighting."; fi
  if [ -n "$r" ]; then tools/gen-image.sh assets-src/gen/$n.png "$pr" square "$r"; else tools/gen-image.sh assets-src/gen/$n.png "$pr" square; fi
  echo "$(date +%T) $n exit=$?"; }
for a in "$@"; do
  while [ "$(jobs -rp | wc -l)" -ge 3 ]; do sleep 5; done
  run "$a" >> assets-src/gen/queue.log 2>&1 &
done
wait; echo "$(date +%T) QUEUE DONE" >> assets-src/gen/queue.log
