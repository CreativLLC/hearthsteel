#!/bin/bash
# Station close-ups at player height + a contact sheet (lighting check where the player stands).
# Usage: tools/closeups.sh <out-prefix> [extra url flags, e.g. "&noao"]   -> <prefix>-<name>.png + <prefix>-sheet.jpg
set -u
cd "$(dirname "$0")/.." || exit 1
pre=${1:-shots/close}; extra=${2:-}
CAMS=(
  "forge:0.6,1.5,-0.9,0.6,1.1,-2.8,58"
  "bellows:2.0,1.6,-1.2,2.6,1.1,-2.85,60"
  "workbench:-1.1,1.6,-1.6,-1.38,1.0,-3.1,60"
  "quench:-1.3,1.6,-0.4,-2.2,0.7,-1.5,60"
  "grindstone:-0.65,1.55,0.85,-1.95,0.8,0.55,60"
  "weapon-rack:-2.5,1.6,-0.7,-4.3,1.4,-1.15,60"
  "material-bench:-2.5,1.6,2.2,-3.95,0.9,2.5,60"
  "rune-bench:-1.5,1.6,1.8,-1.6,0.9,3.1,60"
  "whetstone:0.4,1.6,1.9,0.6,0.9,3.15,60"
  "counter:1.6,1.6,0.6,2.7,1.0,1.75,60"
  "anvil-close:0.9,1.6,1.1,0.3,0.85,-0.1,58"
  "door:2.6,1.6,0.9,6.0,1.2,0.0,62"
)
files=()
for c in "${CAMS[@]}"; do
  n=${c%%:*}; v=${c#*:}
  rm -f "$pre-$n.png"
  for try in 1 2 3; do   # retry: another helper's edit can hot-reload the page mid-shot
    tools/shot.sh "http://127.0.0.1:5173/?shot=cam&cam=$v$extra" "$pre-$n.png" --w 1280 --h 720 --settle 600 | grep -o '"errors":\[[^]]*\]' | grep -v '"errors":\[\]' && echo "^ $n (try $try)"
    [ -f "$pre-$n.png" ] && break
  done
  files+=("$pre-$n.png")
done
node -e "
const sharp=require('sharp');const f=process.argv.slice(1);const W=640,H=360,C=4,R=Math.ceil(f.length/C);
(async()=>{const t=[];for(let i=0;i<f.length;i++){t.push({input:await sharp(f[i]).resize(W,H).toBuffer(),left:(i%C)*W,top:Math.floor(i/C)*H});}
await sharp({create:{width:W*C,height:H*R,channels:3,background:'#000'}}).composite(t).jpeg({quality:85}).toFile('$pre-sheet.jpg');})()" "${files[@]}"
echo "$pre-sheet.jpg"
