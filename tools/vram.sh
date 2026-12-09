#!/bin/bash
# Prints free VRAM on the AMD card. Prints LOW if under 3 GB (then use shot.mjs --soft or wait).
for d in /sys/class/drm/card*/device; do
  [ -f "$d/mem_info_vram_total" ] || continue
  t=$(cat $d/mem_info_vram_total); u=$(cat $d/mem_info_vram_used); f=$(( (t-u)/1024/1024 ))
  echo "free_vram_mb=$f"; [ $f -lt 3072 ] && echo LOW || echo OK; exit 0
done
echo "free_vram_mb=unknown"; echo OK
