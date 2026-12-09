#!/bin/bash
# Paint one client portrait from its studio reference: assets-src/portraits/run.sh <id>
# Writes <id>.png (raw ChatGPT result) and <id>.prompt.txt (the exact prompt text tools/portrait.sh sends).
cd "$(dirname "$0")/../.." || exit 1
id=$1
desc=$(node --input-type=module -e "import { CLIENTS, TIERS } from './src/game/data/index.js'; const c = CLIENTS['$id']; console.log(c.name + ', ' + c.role + ' (' + TIERS[c.tier].label.toLowerCase() + ', ' + c.personality + ' expression). ' + c.look + ' Stylized adult proportions, a believable painted face, not a toy.');")
prompt=$(sed -n 's/.*"\(Use your image generation tool.*Do nothing else.\)".*/\1/p' tools/portrait.sh | sed "s|\$who|$desc|")
printf '%s\n' "$prompt" > "assets-src/portraits/$id.prompt.txt"
tools/portrait.sh "assets-src/portraits/$id-ref.png" "assets-src/portraits/$id.png" "$desc"
