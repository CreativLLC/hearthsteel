#!/bin/bash
# Make one image with ChatGPT's image tool (Codex CLI, Drew's ChatGPT sign-in). Takes 1 to 5 minutes.
# Usage: tools/gen-image.sh <out.png> "<what to make>" [square|landscape|portrait] [reference.png ...]
# Up to 3 runs at the same time is fine. If it fails 3 times in a row (quota), stop using it for a while and make the thing in code.
set -euo pipefail
out="$1"; what="$2"; shape="${3:-square}"; shift 3 2>/dev/null || shift $#
d=$(mktemp -d /tmp/hearthsteel-img-XXXX); imgs=(); i=1
for r in "$@"; do cp "$(realpath "$r")" "$d/ref$i.png"; imgs+=("--image=ref$i.png"); i=$((i+1)); done
refs=""; [ ${#imgs[@]} -gt 0 ] && refs="Use the attached reference image(s) as described. "
cd "$d"
timeout 900 codex exec --skip-git-repo-check --sandbox workspace-write "${imgs[@]}" \
  "Use your image generation tool to make exactly one $shape image. ${refs}The image: $what. Then save the new image into the current folder as result.png (copy it there with a shell command if needed). Do not change any other file. Do nothing else." > log.txt 2>&1 || true
cd - >/dev/null
if [ -f "$d/result.png" ]; then cp "$d/result.png" "$out"; rm -rf "$d"; echo "OK $out"; else echo "FAILED (log: $d/log.txt)"; tail -5 "$d/log.txt"; exit 1; fi
