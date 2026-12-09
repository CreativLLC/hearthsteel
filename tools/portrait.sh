#!/bin/bash
# Paint a client portrait with ChatGPT's image tool (Codex CLI, Drew's ChatGPT sign-in).
# Usage: tools/portrait.sh <reference.png> <out.png> "<who: description of the client>"
# The reference is your clean screenshot of the 3D character. Style comes from docs/ref/2-order.png. Takes 1 to 5 minutes.
set -euo pipefail
ref="$(realpath "$1")"; out="$2"; who="$3"
style="$(realpath "$(dirname "$0")/../docs/ref/2-order.png")"
d=$(mktemp -d /tmp/hearthsteel-portrait-XXXX)
cp "$ref" "$d/character.png"; cp "$style" "$d/style.png"
cd "$d"
timeout 900 codex exec --skip-git-repo-check --sandbox workspace-write --image=character.png --image=style.png \
  "Use your image generation tool to make exactly one square portrait (head and shoulders) of this game character for a dialogue card. Keep the character's face shape, hair, colors and clothes from character.png. Paint it in the style, lighting and colors of style.png: warm forge firelight on one side, cold moonlight blue on the other, rich painted game art, dark background. No text, no frame, no UI. Character: $who. Then save the image into the current folder as portrait.png (copy it there with a shell command if needed). Do not change character.png or style.png. Do nothing else." > log.txt 2>&1 || true
cd - >/dev/null
if [ -f "$d/portrait.png" ]; then cp "$d/portrait.png" "$out"; echo "OK $out"; else echo "FAILED (log: $d/log.txt)"; tail -5 "$d/log.txt"; exit 1; fi
