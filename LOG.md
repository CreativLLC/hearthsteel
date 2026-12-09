# Log

Append only. Newest at the bottom.


## 2026-12-07 21:06 BUILD START
- Orchestrator: Fable 5.2 (plans, checks, hard calls only). Hands-on work: Opus 5.5 helpers (Drew's call, repeated in chat).
- Decision: at most 2 Opus helpers at the same time. Reason: Drew's usage limit; 6 threads once burned a 5-hour window in 30 minutes.
- Decision: helpers can run node, npm, chromium with no permission prompt (tested 21:05 with a small helper). So helpers take screenshots themselves.
- Decision: one browser at a time is enforced with a lock file wrapper (`tools/shot.sh`, flock + VRAM check).
- Decision: plain JavaScript ES modules, no TypeScript, no UI framework. HUD is DOM + CSS over the canvas (sharp at any size, fast to style as parchment and brass).
- Decision: ChatGPT textures are made seamless and get normal + roughness maps offline (`tools/tex-process.mjs`, sharp, dev only), so the game loads fast.
- Phase 0 split: helper A = project scaffold + tools; helper B = character pack + first texture batch.

## 2026-12-07 21:17 Phase 0, part B done (characters + textures)
- Character pack: KayKit Character Pack: Adventurers 1.0 (Kay Lousberg, CC0, from GitHub). Reason: only pack that downloads with no login; 76 clips in each GLB; one shared rig; palette textures are easy to tint. Quaternius outfits look nicer but need 3 packs (breaks the one-pack rule).
- Known limit: no villager or noble bodies and no talk clip. Plan: tint, code-made accessories, Interact clip, head bone look-at. Models are about 2.3 m and chibi: scale about 0.75.
- 10 ChatGPT textures done (stone wall, flagstone, planks, beam, forge brick, leather, iron, parchment, snow, workbench). 0 tool failures. 1 redo (beam). Reference pictures made results too orange: fixed with a color grade in `tools/tex-process.mjs`.
- Not yet checked in the game: only 3x3 tile sheets were checked.
- Next: helper C makes door/window backdrops, title art and the UI art kit while helper A finishes the scaffold.

## 2026-12-07 21:22 PHASE 0 END (setup)
- Scaffold done by helper A: three 0.187.0, postprocessing 6.39.6, n8ao 2.1.1, vite 8.4.1, playwright 1.65.2, sharp 0.35.6. `npm run build` passes. Both shots render at 2560x1440 on the real GPU, 0 console errors, 60 fps (capped by vsync; headroom not measured yet).
- Decision (helper A): ACES filmic, not AgX. AgX washed the fire to cream; ACES keeps the saturated orange of the references.
- Decision (helper A): N8AO for ambient occlusion. Fire light is a wide shadowed spot (a point light blew out the hearth bricks).
- Orchestrator check of `shots/p0-workshop.png` vs `13-workshop.png`: pipeline works; blockout is far too dark and empty (expected). Three biggest gaps for Phase 1: (1) no warm fill light, blacks are crushed; (2) no real props or materials; (3) no haze, light shafts or glossy floor highlights.
- Untested: Firefox, soft-render path, dynamic resolution (not built).
- Timelapse frames saved: 20261207-2122-phase0-*.png

## 2026-12-07 21:22 PHASE 1 START (the room)
- Split: helper D = room shell, materials, lighting, atmosphere, outside. Helper E = stations and props (starts when the UI art helper C ends, to keep 2 helpers at most). Then helper F = first-person hands, hammer, tongs, hot blade, sparks, strike ring for the anvil shot.

## 2026-12-07 21:26 Helper C done (backdrops + UI art)
- 31 ChatGPT images, 0 tool failures: 3 backdrops (`public/backdrops/`), title art, 10 UI pieces, 17 icons (`public/ui/`, manifest.json with 9-slice insets).
- Lesson: magenta background cuts out best for solid pieces; black for glowing icons (green left a fringe).
- Notes: `ring_strike` is thin (draw at 128 px or more); `stamp_grade` needs the grade text drawn in by the game; banner and bar frames stretch sideways only.
- Helper E started: stations and props (anvil, forge, bellows, grindstone, quench, workbench + tool wall, material bench, rune bench, whetstone, racks, counter, yard dummy, set dressing).

## 2026-12-07 21:58 Helper D done (room shell, light, atmosphere)
- Built: thick stone walls, splayed barred window, arched stone door, open timber roof with trusses, 6 lanterns, chains, code-made cobble floor, all 10 texture sets with an anti-tiling shader patch, fenced snowy yard with the 3 backdrops, snow, smoke, embers, dust.
- Fill light: code-made warm environment map + low fill lights. Light shafts: one half-res post pass that marches the haze against the moon shadow map.
- `lighting.setFireLevel(0..1.5)` drives all fire lights. Dynamic resolution safety net is in `core/quality.js` (never triggered).
- Performance, 2560x1440 Ultra, uncapped (`tools/shot.sh <shot> <out> --uncapped`): workshop 199 fps (4.9 ms), anvil 197, counter 210. About 3.3x the target.
- Helper D self-score 7/10 (not a critic score).
- Orchestrator check of `shots/p1d-workshop.png`: big step up, about 5/10 to my eye. Gaps: (1) haze makes the frame one flat yellow-orange; the reference has deep red-brown shadows and local contrast; (2) fire is small and white; the reference fire fills the arch, deep orange; (3) cobbles look uniform and plastic-glossy; the door view is pale and flat. These go to the polish pass after helper E (props) ends.
- Helper F started: first-person gloved hands, hammer, tongs, parametric hot workpiece (`src/workpiece/`), sparks, STRIKE ring + heat bar, `?shot=anvil`.

## 2026-12-07 22:06 Helper E done (stations and props)
- All 12 stations + set dressing are modelled in code: about 402k triangles, 148 meshes (forge 123k, anvil 101k). 6 more ChatGPT textures (sandstone, straw, burlap, red cloth, end grain, rope).
- Setters: forge setHeat, bellows setPump, grindstone setSpin, quench ripple, material bench setHighlight, rack setSlot, dummy hit. Untested in motion.
- Helper E rates weak: bellows (boxy), grindstone (too orange), ores (toy look), billets and rack blades (too dark), dummy (barrel body).
- Workshop frame with all props: 60 fps capped, 7.8 ms GPU, load 5.0 s.
- Orchestrator check (`shots/orc-workshop.png`, `shots/orc-sheet-props.jpg`): about 5/10. Not at the bar yet. Notes sent to a look-pass helper (G): flat monochrome orange; fire is a small white blob; stations away from the forge are murky; metal reads black (no reflections); plastic floor; workshop camera cuts off the left side (racks, grindstone); door view pale; old blockout placeholders still in decor.js.
- Next after helper F: a props rework helper (bellows, grindstone, ores, billets, rack swords, dummy), then the fresh art critic.

## 2026-12-07 22:44 Helper F done, round 1 (hands, workpiece, sparks, anvil shot)
- Built: gloved hands (SDF + Surface Nets, 17 bones, spring-blended grips, arm IK), hammer, tongs, parametric workpiece with 32 heat segments, strike animation with camera kick, instanced sparks, STRIKE ring + heat bar, `?shot=anvil` and `?shot=anvil-idle`. 160 fps uncapped. Helper self-score 6.5/10.
- Orchestrator check of `shots/p1f-anvil.png` vs `1-anvil.png`: strong base, not at the bar. Round 2 notes sent to the same helper (cheaper than a cold start): hammer is tiny and far; left glove reads as a lumpy orange fist; tongs are thin wires; blade is a flat orange cutout; anvil face looks like crumpled foil; sparks are hairlines; camera a little lower and closer.

## 2026-12-07 23:13 Helper F done, round 2 (anvil key shot)
- Changed: big faceted hammer head and hickory handle, dark saddle-brown gloves with stitching and creases, chunky tongs, per-pixel blade heat with scale and hammer marks, dark worn anvil face, dense tapered spark burst, lower closer camera. Fixed a shader NaN (pow) that made frames black. 185 fps uncapped. Helper self-score 6.5/10.
- Orchestrator check of `shots/p1f2-anvil.png`: now reads as a real game shot. Gaps left: anvil body is a black mass, glove fingers a bit sausage-like, blade hot core weaker than the reference.
- Props rework (round 2) sent to helper E: bellows, grindstone, ores + billets, rack swords, dummy, quench liquid, rune bench, whetstone, edge wear, set dressing.

## 2026-12-07 23:19 Helper G done (look pass: light, fire, color)
- Changed: haze tint and fill cut, neutral stone/timber albedo, filmic grade; fire rebuilt (8 flame sheets, coal crusts, embers, arch glow); a lantern or candle at every station; room captured once into a local environment map for metal; per-cobble tint, grime, ash; workshop camera re-framed to show all stations; deep blue door view; blockout leftovers removed. New tools: `tools/compare.mjs`, `tools/closeups.sh`.
- GPU at 2560x1440 Ultra: workshop 6.96 ms capped (4.31 uncapped), anvil 8.81 ms capped (5.4 uncapped). Ultra AO went to half-res to hold this.
- Helper self-score 6.5/10 vs 13-workshop.png.
- Orchestrator check of `shots/p1g-workshop.png`: mood and color separation are right now, fire is good. Gaps: frame is too dark overall; the room reads big and empty with small props (reference is dense and cozy, props chunky); cobbles are too big (make them about 0.35 m); station labels float away from their stations. To fix after the props rework, then the critic.
- Decision: start Phase 2 game core now, in parallel with the Phase 1 polish (different files, no conflict). Reason: wall-clock time. Phase 1 still closes only on the critic scores.

## 2026-12-07 23:37 Helper E round 2 done (props rework)
- Reworked: bellows (2.1 m, pleats fold with setPump), grindstone, three billet tiers + ore chest with glow, rack swords with real blade material, dummy, glossy dark quench liquid with reflections, rune bench (new setGlow), whetstone, edge-wear helper `worn()`, more set dressing. Props now about 498k triangles, 190 meshes.
- Helper rates weak: grindstone color, dummy silhouette, ore crystals a bit toy-like.

## 2026-12-07 23:37 CRITIC ROUND 1 (Phase 1). Prompt is fixed in `docs/critic-prompt.md`.
- `?shot=workshop` vs 13-workshop.png: **4/10** (lighting 5, color 4, materials 3, detail 3, composition 4, UI 6). Fixes: plastic floor and smeared walls; one orange-red wash; room empty, props unreadable, labels far from objects.
- `?shot=anvil` vs 1-anvil.png: **5/10** (lighting 6, color 5, materials 4, detail 5, composition 7, UI 8). Fixes: gloves, handle, floor, anvil look like plastic/rubber and a black silhouette; orange wash and a blown-out hit point; flat blade and murky back wall.
- Target is 7/10 each. The critic is harsher than the helpers' own scores (6.5). Good: that is the point of the critic.
- Decision (orchestrator, how to fix the wash): desaturate the fire and lantern light colors (orange light x any albedo = orange), keep albedo neutral, add a low cool ambient, warm only the highlights in the grade.
- Decision: replace the code-made pillow cobbles and the soft wall texture with new ChatGPT hand-painted style sets (small dark flagstones, chunky cool stone blocks). Painted detail is what the reference has.
- Decision: make the room denser; shrink the room if it still reads as a hall.
- Look pass round 2 sent to helper G (same helper, keeps its context). Anvil shot round 3 goes to helper F when a slot is free.

## 2026-12-08 00:02 Phase 2 helper A done (game core) — started early, Phase 1 is still open
- The whole dagger order plays end to end with the bot (accept, 11 crafting steps + reheat, reveal, test cut, pay, auto-save), 0 console errors. Steps 2 to 11 are stub minigames built from the shared kit; steps 1 (materials) and 12 (test cut + pay) are real.
- Playtest (seed 7, 2560x1440): skill 0.9 = Masterwork (capped by Fine steel), 173 g (128 + 45 tip), 5 stars, 119 s, min 60 fps. Skill 0.4 = Fine, 60 g, 2 stars, wish missed.
- Contract: `create(ctx)` returns start/update/dispose/autoplay(skill); ends with `ctx.done({score, judgements, flaws, stats})`; all input through `ctx.input`. Documented in ARCHITECTURE.md.
- Design calls (helper): primary = left mouse or Space, secondary = right mouse or F; Esc leaves a step with no penalty; price = base x grade x tier + 35% tip when the wish is met; client pays a deposit, player buys steel and ore at the bench.
- Problem found: other helpers' file saves hot-reload the dev server and abort bot runs. Fix (turn HMR off in the shared server) given to the anvil round 3 helper.
- Known weak: never played by hand with real pointer lock; carrying pose hides the right arm; bot at 0.9 scores near 1.0 on stubs (tune in Phase 7); GOLD/NIGHT plates show "OLD"/"IGHT" (icon covers the first letter, in the look helper's work in progress).
- Started: anvil key shot round 3 (fresh helper, with the critic's notes).

## 2026-12-08 00:31 Helper G round 2 done (workshop look)
- Changed: yellow-orange lights + cool ambient + cool shadow grade; new ChatGPT cobble floor (0.4 m stones) and chunky block wall textures; iron straps on timber; wider forge hood; framed weapon rack; bluish quench water; open fat bellows; darker grindstone; barrels, crates, sacks, chains; lower closer camera; moon in the window; labels pinned to stations and restyled with the UI kit; GOLD/NIGHT medallions; coal lumps cut to 20 triangles each. Room stays 9 x 7 m (back row fills 6.2 m of wall).
- GPU: workshop 7.2 ms capped, counter 6.2, anvil 9.0. Load to ready is about 8.9 s; 4.9 s of that is game setup, likely the hands arm meshing (to fix by the hands helper).
- Helper self-score 5.5/10.
- Orchestrator check of `shots/p1g2-workshop.png`: clear step up; reads as a real game now. Gaps: still darker and less saturated-warm than the reference; anvil small with a huge black shadow wedge; lower left is dark; ANVIL label is not at the anvil.
- Decision: minigames are written at final "juicy" quality directly (Phase 2 and Phase 3 work merged per minigame) by 5 small helpers of 2 minigames each, 2 at a time. Reason: smaller helper contexts cost less than 2 big batches, and no rewrite between phases. Phase 3 then is review + tuning.
- Designs for all 10 minigames are the orchestrator's (in the helper prompts). Started: heat + normalize.

## 2026-12-08 00:41 Anvil round 3 done + CRITIC ROUND 2 (Phase 1)
- Anvil round 3 (helper): matte gloves, code-made dry wood handle, gunmetal anvil material, tight impact flash, forged guard block on the blade, darker tongs. Fixed: hands were invisible in `?shot=anvil` (carry code hid them). HMR is now off in the shared dev server (`HS_NO_HMR=1` in tools/dev.sh). anvil gpuMs 8.94. Playtest 0.9 passes, min 55 fps. Helper self-score 6/10.
- Critic round 2, `?shot=workshop`: **5/10** (was 4) (lighting 5, color 4, materials 6, detail 4, composition 4, UI 6). Fixes: murky, underexposed, brown-grey, black corners and ceiling (reference glows saturated amber everywhere); empty lower half and weak anvil; labels point at nothing.
- Critic round 2, `?shot=anvil`: **6/10** (was 5) (lighting 6, color 5, materials 5, detail 6, composition 7, UI 8). Fixes: hot metal does not read as hot (blade rusty brown, sparks pale hairlines, anvil face lifeless); hammer khaki box, tongs lumpy, left glove puffy rubber; muddy sepia color.
- Problem: round 1 said "orange wash", round 2 says "murky brown-grey". We overcorrected. Decision: measure instead of guess. New tool `tools/lookstats.mjs` (luminance percentiles, saturation, hue histogram, zones) compares each frame with the reference; the look helper must match the reference's numbers, then judge by eye. Direction: bright and saturated amber like the reference, variety from value and local hue, red-brown shadows, one clean blue note (window).
- Orchestrator check of the anvil frame: the room behind is good now. The blade got worse (thin rusty stick). Next anvil round: blade wide and glowing as a light source, dark iron hammer, crisp tongs, glove geometry (not shading).
- Started: workshop look round 3 (fresh helper). Anvil round 4 and minigame helper M2 follow when slots free up.

## 2026-12-08 03:21 Usage limit pause ended
- Both helpers (workshop look round 3, minigames heat + normalize) were stopped by the 5-hour usage limit. It reset at 03:20 Pacific. Both resumed with their context intact. The time between the last helper activity and this entry was idle (not AI work time): see the newest file times in `shots/` for the stop time.

## 2026-12-08 03:36 Minigame helper M1 done: heat + normalize (final quality)
- heat: pump the bellows on the beat, hold the needle in the 1000 to 1200 C band while the soak dial fills, pull out at the top of the band; over 1250 C sparkler sparks, then burnt steel. Reheat mode: 3 s soak.
- normalize: magnet on a chain clings until 770 C, then lets go; pull out right after; 3 cycles (825, 805, 790 C), shrinking window; quick air-cool time-lapse.
- simulate mean scores (20 seeds) at skill 0.2 / 0.5 / 0.8 / 1.0: heat dagger 0.36 / 0.59 / 0.80 / 0.98; normalize dagger 0.36 / 0.53 / 0.84 / 1.00. Durations: heat 11 to 17 s (dagger), reheats 7 to 10 s, normalize 23 to 25 s.
- Playtest: skill 0.9 ok, 0 errors, min 60 fps; skill 0.4 ok, 0 errors, min 55 fps.
- Kit additions: `kit.thermo` (banded heat gauge), `kit.callout`. Bug fixed: magnet did not re-stick after cycle 1.
- Helper rates both 7/10 fun/readability. Weak: blade is a thin streak in the heat view; magnet small on screen.
- Started: anvil key shot round 4 (fresh helper).

## 2026-12-08 03:42 Workshop look round 3 done
- New tool `tools/lookstats.mjs`. Against 13-workshop.png (median brightness / saturation / near-black share): before -27% / -9% / 0.6% vs 3.4%; after -11% / +6% / 4.5% vs 3.4%. Hue now 71% orange, 28% red (reference 57% red).
- Root cause of the brown-grey look: the contrast step in the grade clipped the blue channel to zero in dark areas. Contrast now works on brightness only.
- Changed: stronger fire key, hood up-light, roof fills, amber lantern glass, moon disc in the window, raised shiny quench water, closer lower camera with the anvil as hero (hot blade + frozen sparks set in the shot file), grindstone moved to (-1.95, 0.55), counter moved to (2.7, 1.75) with cloth, ledger, quill, lantern; about ten new floor props; chains 9 to 3; labels pinned per shot with brighter gold plates.
- GPU: workshop 7.8 ms, anvil 9.24 ms (over the 9 ms budget; passed to the anvil helper). Helper self-score 6.5/10.
- Bug found: sparks can upload NaN heat after a bounce and bloom turns the frame black. Passed to the anvil helper.
- Orchestrator check of `shots/p1h-workshop.png`: now clearly the reference's look (warm, full, readable). My guess 6.5 to 7. Critic round 3 runs when the anvil round 4 helper ends.
- Started: minigame helper M3 (grind + polish). M2 (forge + fuller) waits for the anvil helper, because both touch the hands and workpiece.

## 2026-12-08 04:23 Anvil round 4 done + CRITIC ROUND 3 (Phase 1)
- Anvil round 4 (helper): broad flat blade with ridge and tang (1.7x real width), redder glow, two blade lights, dark gunmetal hammer, remodelled tongs (flat bars, rivet boss, V jaws), remodelled left glove, strap + buckle on the right cuff, about 280 thicker orange sparks per strike, NaN-spark bug fixed, banded stump. Arm meshing now in 3 workers + cached in browser storage. Load 9.05 s to 5.5 s cold (about 3.5 s cached). anvil GPU 9.32 to 8.46 ms. Playtest 0.9 ok (min fps 50). Helper self-score 6.5.
- Critic round 3, `?shot=workshop`: **6/10** (4, 5, now 6) (lighting 6, color 5, materials 5, detail 6, composition 5, UI 7). Fixes: everything is one orange (needs blue moonbeam, purple-brown shadows, accents); every material is the same embossed clay; stations do not read (thin bellows, no clear tool wall, cropped foreground clutter), labels float.
- Critic round 3, `?shot=anvil`: **6/10** (5, 6, 6) (lighting 6, color 5, materials 4, detail 6, composition 7, UI 8). Fixes: materials look like clay (left glove a mud lump, embossed floor/walls/barrels); flat orange-sepia wash with lifted shadows; blade is a flat orange slab with even brightness, hammer hides the contact point.
- Orchestrator diagnosis: three themes repeat in every round, so they are the real job: (1) normal maps derived from albedo brightness give a uniform emboss on everything; roughness is the same everywhere; (2) one hue and one value band (needs value falloff, violet shadows, a strong blue moonbeam, accents) without losing brightness; (3) bellows, tool wall and labels.
- Decision: rebuild height/normal maps from joint detection + distance transform (chunky clean stones, crisp mortar) instead of brightness emboss; give each material class its own surface response.
- Started: workshop look round 4 (materials and hue, fresh helper). Next for the anvil shot: left glove = mirrored right glove (the right one reads well), blade heat ramp from the strike point (white-yellow core to deep red at tip and tang, scale flakes), hammer angled and bevelled so the flash shows.

## 2026-12-08 04:38 Minigame helper M3 done: grind + polish (final quality)
- grind: hold primary to press on the wet spinning wheel, steer the HOLD THE ANGLE needle (mouse Y or W/S); too steep gouges, too shallow skates; dip in the trough when the heat meter climbs; side A, flip, side B; bevel goes from dark scale to bright steel.
- polish: one stroke per bar: press on the downbeat, follow the guide (mouse X or A/D), lift on beat 4; sides flip by themselves; last two strokes on the strop; edge line grows heel to tip; final glint.
- simulate mean scores at skill 0.2 / 0.5 / 0.8 / 1.0: grind dagger 0.32 / 0.51 / 0.83 / 0.99 (13.6 to 19 s); polish dagger 0.37 / 0.59 / 0.88 / 1.00 (27.5 s).
- Playtest: 0.9 ok (grind 0.93, polish 0.98), min fps 50, 0 errors. 0.4: failed once on fps 49 at the material bench, rerun ok (min fps 50).
- Watch item: playtest min fps sits right at the 50 floor (hitches, likely shader compiles or CPU spikes). Needs a performance pass before Phase 3 closes.
- Helper scores: grind 7/10, polish 6/10 (gloves cover the short dagger in the top-down view).
- Values for the workpiece shader to take over: bevelGround, gouge, edgeHeat, edgePolish, edgeGleam, glintU. Given to the anvil round 5 helper.
- Started: anvil key shot round 5 (fresh, targeted: mirrored left glove, blade heat ramp, forged hammer head angled off the flash, dark anvil face, finish values in the workpiece).

## 2026-12-08 05:13 Anvil round 5 done
- Changed: both gloves share one leather material (the texture bump and wrinkle noise that gave the clay look are gone; seams, knuckle creases, soot, wear, soft sheen stay); left fist moved along the reins so cuff and forearm show; blade heat profile `forgingHeat` (yellow-white at the strike, orange, cherry tip, black-red tang, 15 to 30% scale flakes); forged hammer head (chamfers, crowned sides, domed face) landing 3 cm past the blade center so the contact shows; darker satin anvil face with hot edge lines; workpiece `setFinish({...})` (ground bevels, gouges, edge polish, glint) + `?shot=blade-finish`.
- anvil GPU 8.46 ms, load about 5.4 s. Playtest 0.9 ok, min fps 50. Helper self-score about 7.
- One unexplained console error on a first workshop run (rerun clean). Watch for it.
- Started: minigame helper M2 (forge + fuller), the heart of the game.

## 2026-12-08 05:15 Workshop look round 4 done + CRITIC ROUND 4 (Phase 1)
- Look round 4 (helper): height/normal maps rebuilt from joint detection + distance transform for 7 textures; AO baked into color; roughness maps now load (a bug had broken them) and carry meaning; per-material surface response; deep blue moonbeam; purple-brown shadows; accents; bellows rebuilt as a big riveted board; 1.35 m tool wall; rack in frame; cropped foreground props removed; labels on objects. GPU: workshop 7.83 ms, anvil 8.50.
- Critic round 4, `?shot=anvil`: **7/10 — PASSES** (5, 6, 6, 7) (lighting 7, color 7, materials 6, detail 7, composition 6, UI 8). Notes for later polish: anvil reads as a soft dark mass; blade a flat glowing plank; left hand reads as bare skin holding a thin rod; moonbeam too wide and saturated; impact bloom too big.
- Critic round 4, `?shot=workshop`: **6/10** (4, 5, 6, 6) (lighting 6, color 5, materials 5, detail 6, composition 6, UI 7). Fixes: one flat orange-brown with no dark values (haze veil); materials toy-like (floor = big pale slabs with thick black cartoon cracks, grindstone a cream disc, bellows a jumble of planks, walls soft); blue shaft too thick and labels too bright and too high.
- Orchestrator note: my round 4 request for joint-based normals made the floor worse (wide black joints, flat slabs). Corrected in round 5: thinner joints, smaller cobbles, darker floor.
- Decision: the veil is the root cause of "wash" in rounds 1, 3, 4. Round 5 cuts global haze and glow, keeps local halos, shapes light as pools with near-black between them, without lowering brightness inside the pools.
- Workshop look round 5 sent to the same helper (keeps its small context). This is the last round before the cap (see PROGRESS.md).

## 2026-12-08 05:27 Workshop look round 5 done + CRITIC ROUND 5 (Phase 1)
- Look round 5 (helper): haze now only a local halo near lights; smaller cobbles (tile 1.9 m) with 1 cm joints and a darker floor; sharper wall stone shoulders; grey sandstone grindstone; level bellows showing a leather wedge; moonbeam at a third of its strength; labels 20% smaller, no glow, pinned low. GPU: workshop 7.69 ms, anvil 8.38 ms.
- Critic round 5, `?shot=workshop`: **6/10** (4, 5, 6, 6, 6) (lighting 6, color 5, materials 5, detail 5, composition 5, UI 7). Fixes: dim and sepia, corners crushed (wants bright amber + a strong blue shaft); floor is flat slabs with decal-like grout, wood lacks grain and highlights; empty floor in the bottom third, bellows / workbench / counter do not read.
- Critic round 5, `?shot=anvil`: **6/10** (5, 6, 6, 7, 6) (lighting 7, color 7, materials 5, detail 6, composition 6, UI 8). Fixes: anvil smooth dark plastic, blade a flat strip with a bloom smear; sparks like vector streaks, left hand reads as bare rubbery skin; background generic, floor outlines cartoon-thick.
- HONEST STATUS: Phase 1's check (7/10 on both shots) is NOT passed after 5 critic rounds. Scores sit at 6 plus or minus 1. The single critic is noisy: it asked for less orange (round 1), more brightness (2), less orange (3, 4), more brightness (5). Chasing each note makes the look swing.
- Decisions (orchestrator):
  1. The blocking cap is reached. The build moves on; Phase 1 stays open as a parallel "look track" (one helper slot) while gameplay phases continue in the other slot. Timelapse frames for phase 1 saved now (20261208-0527-phase1-*.png) as the state at the cap.
  2. Scoring changes from now on: 3 critics per shot, take the median; plus an A/B check (new frame vs last accepted frame: which is closer to the reference?) so a round is only accepted when it is a real step forward.
  3. Exposure is fixed by numbers, not by notes: match the reference's lookstats in all 9 zones (median near round 3's level AND local contrast near the reference). No more global swings.
  4. Structural change for materials (the stable weakest sub-score, 4 to 6 in every round): normal-mapped flats cannot give the reference's chunky stones. Build the floor cobbles and the wall blocks as real instanced geometry (rounded stones with real gaps and silhouettes, per-stone tint), with painted albedo on top.

## 2026-12-08 08:22 Usage limit pause ended (second pause)
- The 5-hour usage limit stopped minigame helper M2 (forge + fuller) mid-task. It reset at 08:20 Pacific. M2 resumed with its context intact. The time before this entry since the last file activity was idle, not AI work time.
- Started: look track round 6 (fresh helper): real instanced geometry for floor cobbles and wall blocks; exposure matched to the reference zone by zone (numbers from tools/lookstats.mjs are in its brief); bench top, counter dressing, bellows light, moon shaft.

## 2026-12-08 08:23 Note from Drew: be careful with usage
- Drew: 32% of the weekly usage is gone and we are still on Phase 1; about 20% went overnight. He wants top quality, but not big spend for minor gains.
- Orchestrator review: look rounds 3, 4 and 5 cost three full helper sessions and gave no score gain (6, 6, 6). That was the waste.
- New rules (orchestrator), effective now:
  1. Look track: round 6 (real stone geometry, a structural change) is the LAST look round before Phase 9. After it: one critic score per shot, then Phase 1 closes with whatever score it has. Phase 9 gets one final polish pass.
  2. No 3-critic panels. One critic per shot, only at phase ends. An A/B check only when a round's value is in doubt.
  3. Helper tasks: at most 5 or 6 screenshot loops (no more "at least 10"), loop frames at 1280x720, full size only for final frames. Smaller task scopes so helper contexts stay small.
  4. A fix round is allowed only when a score is 2 or more under target, or something is visibly broken. No rounds for 1-point polish.
  5. Both running helpers got the new limits by message.

## 2026-12-08 08:29 Notes from Drew after his first walk in the game
- "It's looking pretty good." Two notes: the room is a little too dark, and a little too small; he wants a little more space to move around. He will review again when the orchestrator says it is at a good point.
- Decision: both notes go to the running look helper (round 6) and come before its other items: exposure on the bright side of the reference numbers, checked from eye height; tighter station colliders (they were whole bounding boxes, which block too much floor); loose props moved to the walls; room about +1 m deep and +0.5 to 1 m wide while the walls are being rebuilt.
- Lesson: my "dense and cozy" direction and the round 5 darkening went too far for real play. The owner's eye at walking height counts more than the wide shot.

## 2026-12-08 08:35 Note from Drew: minigames must not all be timing games
- Drew played about 5 minutes: "a few that are timing is good, but we need other styles too." Cause of what he saw: 6 of the 10 crafting steps are still the same stand-in (a 5-second timing ring).
- Orchestrator audit of the plan: too many steps leaned on "press at the right moment" (normalize, temper, the plunge, forge, fuller strikes, polish, wrap). Redesign so each step has its own style:
  - material: choose (decision). DONE.
  - heat: pump rhythm + hold a needle (balance). DONE.
  - forge: rhythm + aim (the one true rhythm game). In work.
  - fuller: steady-hand steering; strike at your own pace, judged on centering only (no timing). Changed now by message to helper M2.
  - normalize: watch the magnet, pull out (the one pure timing game). DONE.
  - grind: hold an angle (analog balance). DONE.
  - harden: paint the heat even along the blade by moving it in the fire (spatial), choose oil or water (risk decision), then hold it straight in the quench against steam kicks (balance). No timing ring.
  - temper: draw the temper colors: move the blade over the coals so heat creeps from spine to edge until the color pattern matches the target strip (spatial heat control), not "stop at the right moment".
  - enchant: memory + drawing: see the rune, then trace it by hand with the mouse; accuracy counts, not the beat.
  - polish: smooth stroke following a guide (rhythm-follow). DONE.
  - hilt: a balance puzzle (pick guard, grip, pommel so the balance point lands in the target zone and the wish is met), then wind the leather with a circular mouse motion at even tension, then 3 peen taps.

## 2026-12-08 08:45 Minigame helper M2 done: forge + fuller
- forge: rhythm on the key-shot view: markers on the blade with rings closing on the beat, aim along the blade (magnetism), flip on the last beat of each phrase, steel grows into a gold ghost outline over 3 stages (Draw Out, Point, Bevels), cooling with reheat and resume, slow-motion hero blow. 3 patterns per stage.
- fuller: per Drew's note, no timing: steer the tool to the center line, strike at your own pace, judged on centering; drift grows toward the tip; cooling is the pressure. 6 blows (dagger), 10 (longsword).
- simulate mean scores at skill 0.2 / 0.5 / 0.8 / 1.0 (10 seeds): forge dagger 0.33 / 0.52 / 0.87 / 0.95 (31 s, one heat); forge longsword 0.17 / 0.49 / 0.83 / 0.93 (about 48 s, two heats); fuller dagger 0.39 / 0.54 / 0.83 / 0.96 (6 to 8 s).
- Playtest: plays through with 0 console errors at both skills, but FAILS the fps check on one hitch frame (100 ms, fps 49) at the material bench and 52 to 53 at the whetstone. Not in the anvil games. Fix given to helper M4 (precompile shaders at load, keep light count constant).
- Tuning note for Phase 7: fuller at skill 0.4 scored 0.11 in the playtest (too harsh).
- Helper scores: forge 7/10, fuller 5/10 (tool small, groove hard to see on hot steel, hammer arm comes over the top). Fuller visuals go on the Phase 3 feel list.
- Workarounds to clean up later: the forge game drives the hammer itself (hands `strikeAt` overlaps on fast notes); wandering groove is an overlay (workpiece shows only a centered fuller).
- Started: minigame helper M4 (harden + temper), redesigned as spatial heat control games (no timing rings), plus the hitch fix.

## 2026-12-08 08:52 Look round 6 done + CRITIC ROUND 6 + PHASE 1 END (the room) — check NOT passed
- Look round 6 (helper): floor = 684 real cobble stones (56k triangles, 1 draw call) on a dark grout plane; walls = 925 real blocks (65k triangles); exposure matched by zone (whole frame p50 -5% vs reference, was -56%; near-black 6.4%, was 27.5%; hue red 55 / orange 44 vs 57 / 38). Drew's notes: room is now 9 x 8 m (1 m deeper; width kept, widening needs new roof trusses), station colliders cover only the real footprint, player radius 0.28 to 0.24, loose props at the walls, narrowest path about 1.26 m; two lanterns added in the front half. Skipped for budget: bench top, bellows, moon and water tuning.
- GPU now: workshop 8.9 ms, anvil 9.0 ms (over my 8.0 / 8.5 budgets; still 60 fps capped). Load 5.5 s. Orchestrator check: all 8 other views (yard, counter, 6 minigame shots) render with 0 errors after the room change.
- Critic round 6 (one critic per shot, the final Phase 1 score): `?shot=workshop` **6/10** (lighting 5, color 6, materials 5, detail 5, composition 5, UI 8); `?shot=anvil` **6/10** (lighting 5, color 6, materials 5, detail 6, composition 6, UI 8).
- Critic notes: flat single-tone light, wants near-black corners and a stronger forge; stones oversized and pillow-like; props sparse; bellows a flat corrugated sheet; left hand reads as bare skin on a thin rod; blade a flat orange slab.
- Conflict, decided: the critic wants a darker room with near-black corners; Drew (owner, played it) says the room is too dark. Drew's notes win. The room stays bright.
- PHASE 1 ENDS HERE with 6/10 on both shots (target was 7). Six critic rounds: workshop 4, 5, 6, 6, 6, 6; anvil 5, 6, 6, 7, 6, 6. Reason for closing: Drew's usage rule (no big spend for small gains) and three rounds with no score gain. One polish pass is planned in Phase 9. Timelapse frames: 20261208-0852-phase1-*.png.
- Phase 9 look list (only real, repeated faults): left glove reads as bare skin and the tongs as a thin rod (3 rounds); blade heat gradient reads flat (3 rounds); bellows shape (4 rounds); stone scale a bit large and regular; forge should out-shine its surround; GPU back under 8.5 ms.
- Started: minigame helper M5 (enchant + hilt) in the free slot. With M4 it completes all 10 crafting minigames.

## 2026-12-08 09:20 Minigame helper M4 done: harden + temper (spatial heat control, no timing)
- harden: slide the blade through the fire's hot spot until all 10 heat-map bars sit in the 800 to 830 C band together; pick oil or water; plunge; hold it upright on a plumb gauge against steam kicks.
- temper: move the blade over low coals (along, and nearer or farther); oxide colors spread from the spine and never fade; match the weapon's wanted bands, then set it down.
- simulate mean scores at skill 0.2 / 0.5 / 0.8 / 1.0 (dagger): harden 0.28 / 0.63 / 0.77 / 0.99; temper 0.43 / 0.51 / 0.71 / 0.96. Durations 15 to 35 s. Tuning note: longsword temper peaks at 0.74 (too hard); temper low end a bit high.
- Hitch fix (3 causes, all the same root: the number of lights changed at runtime, which recompiles every material): workpiece lights, work lights and the polish lamp now exist from load and only change brightness; minigame materials and CSS are prewarmed at load (`src/minigames/kit/prewarm.js`). Playtest 0.9 passes: min fps 54, 0 errors. One 100 ms hitch left at the rune bench.
- Playtest 0.4 fails in the hilt step (`hilt/meshes.js:130 r is not defined`): helper M5 is still building that step.
- Helper scores: harden 7/10, temper 6/10 (colors on the real blade are faint under the orange fire light).
- Started early (free slot, no file conflict): Phase 4 part A, the music (engine, reverb, synthesized instruments, composed tracks, beat clock lock, offline WAV checks).

## 2026-12-08 09:43 Minigame helper M5 done + PHASE 2 END (vertical slice) — check PASSED
- enchant (memory + drawing): each rune draws itself on the blade, fades to a ghost; cut it with a mouse-driven chisel tip, any stroke order, judged on shape; ore charge drains slowly; own 12-rune alphabet, 4 per element.
- hilt (puzzle + winding + peen): pick guard, grip, pommel against a live balance-point diagram, weight wish and budget; circle the mouse to wind the leather with even tension; 3 own-pace taps to peen the tang.
- simulate at skill 0.2 / 0.5 / 0.8 / 1.0: enchant dagger 0.36 / 0.51 / 0.87 / 0.98 (20 to 27 s); hilt dagger 0.52 / 0.64 / 0.84 / 0.94 (24 to 34 s; too forgiving at low skill, tune in Phase 7).
- Orchestrator check, full dagger order by the bot (seed 7, 2560x1440), all 12 steps with real minigames:
  - skill 0.9: ok, Masterwork, 173 g, min fps 54, 0 errors. Step scores: heat 0.94, forge 0.91, fuller 0.72, normalize 0.86, grind 0.93, harden 0.93, temper 0.81, enchant 0.92, polish 0.98, hilt 0.91.
  - skill 0.4: ok, Common, 40 g, 1 star, 274.8 s, min fps 53, 0 errors. Step scores: heat 0.70, forge 0.53, fuller 0.11, normalize 0.27, grind 0.37, harden 0.38, temper 0.69, enchant 0.50, polish 0.62, hilt 0.54.
  - (A first 0.4 run failed on a transient error from the music helper's half-written file `src/audio/dsp.js`; the rerun passed.)
- Minigame styles now, per Drew's note: choose (material), pump + hold (heat), rhythm (forge), steady hand (fuller), timing (normalize), angle balance (grind), heat spreading + choice + plumb balance (harden), heat painting (temper), memory + drawing (enchant), stroke follow (polish), balance puzzle + winding (hilt).
- PHASE 2 ENDS HERE. Timelapse frames: 20261208-0942-phase2-*.png.
- Phase 3 feel list (from helper reports and my check sheets): hilt view (plastic-looking parts, wrap hard to read, no gloves in view); enchant (flat blue bench circle, no gloves, glow not in element color); temper colors faint on the real blade; fuller (tool small, groove hard to see, arm over the top; 0.11 at low skill); forge blade washed out under sparks; polish view framing; one 100 ms hitch at the rune bench.
- Decision: tell Drew this is the review point. The feel pass (Phase 3) waits for his notes so one pass covers both. Meanwhile work that does not depend on his notes goes on: music (in flight) and Phase 5 part A (weapon types and the finished-weapon model).

## 2026-12-08 09:51 Phase 4 part A done: the music
- Instruments, all synthesized in code: lute + bass lute and harp (Karplus-Strong with pick-position comb and body resonances), hurdy-gurdy drone on D and A with a trompette buzz, recorder (odd harmonics + breath noise + chiff + vibrato), bodhran and frame drum, hand bells (8 inharmonic partials). Room reverb impulse generated in code (about 1.15 s, stone room).
- Tracks, all 84 bpm, 4/4 (the beat clock was already 84, so minigame tuning is unchanged): `workshop` D Dorian, 118 bars = 5:37 before the loop (intro, lute AA'BA'', flute over harp, harp-and-bells interlude, reprise with counter-melody); `rush` layer, bar-aligned; `shop` D Mixolydian AA'BB', 91 s; stingers masterwork, levelup, order-done, night-end.
- Checks (`node tools/audio-check.mjs`, WAVs + check.txt in `shots/audio/`): workshop peak -3.2 dBFS, -18.1 LUFS, section swing 1.8 dB, 0 out-of-mode notes, beat lock 0.01 ms mean / 0.02 ms max. workshop + rush: -1.9 dBFS, -16.6 LUFS. shop: -17.0 LUFS. Repeats vary (0.42 to 0.93 similarity). Instrument bands are separate (bass 136 Hz, drone 209, lute 250 to 470, harp 660 to 960, flute 850 to 1120, bells 2.1 to 3 kHz).
- Playtest 0.9 passes, 0 errors. No npm libraries added.
- Helper's honest guess of the weakest sounds (nobody has heard it yet): the recorder may sound like a synth; drums and trompette may sound like synth toms. Drew judges by ear.
- Hooks waiting for later phases: shop:open / shop:close, tier:up, rush:level.
- Started: Phase 4 part B (sound effects, ambience, volume sliders, mute key).

## 2026-12-08 13:22 Usage limit pause ended (third pause) + Drew's review notes
- The 5-hour limit stopped both helpers (sound effects; weapons). It reset at 13:20 Pacific. Both resumed with their context. Idle time before this entry is not AI work time.
- Drew played 7 of the 12 steps: "feels pretty dang good", "in general, the games are very good". Some games are a little unclear on the first try: he says that is fine, no change.
- Drew's notes:
  1. Mouse feels funky, too fast, like acceleration is on. Wants a settings page with mouse speed. Action: raw input (pointer lock with unadjustedMovement), a Mouse speed slider (default lower), applied to look and to the minigame axis. Given to the sound helper, who is building the settings panel.
  2. Forge (hammering the blade): the timing cue uses the same filling circle as other steps. He wants a different look: a big circle on the blade that shrinks to a small circle; strike when it reaches it. Action: make a shrinking approach ring on the blade the main cue in `forge` and drop the filling STRIKE dial there. Goes into the Phase 3 feel pass, right after the weapons helper (same files).
- Phase 3 feel pass scope is now fixed: Drew's forge ring; then the short feel list (fuller visuals and low-skill harshness, hilt view, enchant bench circle and element color, polish framing). No changes for first-try clarity.

## 2026-12-08 14:14 Phase 4 part B done + PHASE 4 END (music and sound) — number checks PASSED; not yet judged by ear
- Sound effects: all 105 `sfx` names found in the code have a synthesized sound (100%). Hammer = click + falling thud + blade ring + anvil ring; measured: ring 330 Hz at 1150 C up to 880 Hz at 600 C; blade ring lasts 0.06 s hot, 0.70 s cold; dagger 684 Hz vs longsword 470 Hz at 870 C. Perfect hits add a soft D6/A6 ring in the music's key.
- Hammer transient lands 0.39 ms from the beat (max 0.72 ms). Known side effect: the sound comes about 50 ms before the hammer visibly lands. To fix in the feel pass (make the swing land on the beat).
- Busy forge scene (20 s, music + effects): peak -2.0 dBFS, -18.4 LUFS. Ambience: fire bed following the fire level, wind and snow near the door and in the yard (reverb drops to 25% outside), rare distant village sounds.
- Settings panel (Esc while walking, or the gear button): music, effects, mute (M), mouse speed, invert Y, quality. Saved in localStorage.
- Drew's mouse note: cause found. Pointer lock passed the OS mouse acceleration through. Now raw input (`unadjustedMovement`, fallback for Firefox) and a Mouse speed slider (0.2x to 3x, default 0.7x) for look and minigames. Left as is: in minigames vertical mouse movement goes about 1.8x farther than horizontal (to check for the drawing and circle gestures in the feel pass).
- Playtest 0.9: Masterwork, min fps 57, 0 errors, 2975 sounds played, none late.
- Helper's guess of the most fake-sounding: distant dog bark, grindstone screech, lightning buzz. Music guess: recorder, drums. Drew judges by ear (his notes go to NOTES in PROGRESS.md).
- PHASE 4 ENDS HERE. Timelapse frames: 20261208-1410-phase4-*.png. (Phase 3, the feel pass, is still open: it waits for the weapons helper because both edit the same minigame files. Phases 3 and 5 will close after it.)
- Started early (free slot): Phase 6 clients (KayKit characters with palette tints and code-made accessories, 12 clients in 4 tiers, look-at, talk, reactions, dialogue panel, ChatGPT portraits, counter shot).

## 2026-12-08 14:16 Phase 5 part A done (weapon types + finished weapon)
- Four weapon types (dagger, longsword, axe, spear), each with its own billet, in-progress and final shape. Bad work shows on the model (bend, kink, uneven edge, wavy bevel, gouges, crack line, burnt pitting). Bug fixed: badly bent blades moved off the table.
- One blade material (`src/workpiece/material.js`): steel tiers, temper bands, fuller, gouges, crack, edge line, engraved runes per element. `bench/overlay.js` is deleted. Still separate meshes: rune guide glyph, fuller guide line, ghost outline, hilt step parts.
- `buildFinishedWeapon(gwOrDesc)` in `src/weapons/finished.js` (grip/tip anchors, `setRuneGlow`, `setElementFx`). Used by the reveal, the client's hand, the rack. `describeWeapon` = small JSON saved in `history[].piece`. `src/weapons/showcase.js` = display table (can become the Smith's showcase in Phase 8).
- Element look at rest (`elementfx.js`): frost mist, embers, lightning arcs; `fx.burst()` is the hook for the test-cut effects (part B).
- Rune bench hitch fixed (the enchant ore added a light at runtime; now it uses the shared station lamp).
- Playtests (`--weapon` option): dagger 0.9 Masterwork (min fps 57), dagger 0.4 Common (57), longsword 0.8 Superior (57; harden 0.38, temper 0.34 = tuning note for Phase 7), axe 0.8 Masterwork (57), spear 0.8 Masterwork (58). 0 errors.
- GPU: about 0.1 ms per finished weapon at 2560x1440 (one measurement).
- Helper's own score for `?shot=weapons`: 6/10. Weak: steel reads a little copper in warm light, frost mist faint, axe fire runes do not show on the cheek, axe beard could hook more. These go to part B (reveal look) and the Phase 9 look list.
- Next in this slot: Phase 3 feel pass (one lean helper). Phase 5 part B waits for the clients helper (both touch the test cut and the yard shot).

## 2026-12-08 15:31 Phase 6 first pass done (clients); counter frame is 5/10, target 7: ONE fix round started
- 12 clients in 4 tiers (villagers Ylva Hart, Bram Tolley, Old Marta Fenn; adventurers Kestrel Vane, Dorn Ashby, Pip Marrow; knights Ser Aldric Penhallow, Dame Corva Tallis, Ser Hamish Oakes; nobles Lady Seraphine Vey, Lord Osric Thorne, Countess Elsbeth Drey). Each: personality, lines, 2 to 3 orders with a story and a wish. Two new wish checks (maximum weight, minimum quality). Ylva's dagger stays the first order.
- Variety: per-client repaint of the pack's colour texture, pack parts shown/hidden/moved, 17 code-made accessories on bones, snow on top surfaces, warm/cold rim term.
- Life: cross-faded clips, breathing, head and spine follow the player, talk bob and gestures, walk in and out, weapon-fitting swing in the yard with a timed hit, three reactions.
- Dialogue panel (parchment and brass, portrait, word-by-word reveal). 12 of 12 portraits made with ChatGPT on the first try (`public/portraits/`, raw + prompts in `assets-src/portraits/`, in CREDITS.md).
- Playtest 0.9: Masterwork, min fps 57, 0 errors. Load-to-ready 5.9 s. Counter frame 7.67 ms GPU. GPU per client NOT measured (timer gave the same number twice).
- Orchestrator's look at `shots/p6-counter.png`: the order card and the portrait look very good. The 3D client is the weak part: it stands too close (the head fills the frame), flat faceted shading, flat orange light on the face, it reads as a toy. Sheet `shots/p6-clients.jpg`: tiers read at a glance; tabards and aprons are flat boards; one villager has a stick through the body; one knight has a part clipped at the frame edge.
- Decision: score is 2 under target and "people must look great" is a brief rule, so one fix round is allowed by the usage rule. Scope: framing (client further back, waist-up), smooth shading + fabric/leather/metal surface detail, shaped light on the character (warm key, cold rim, darker fill), eye glints and blinks, cloth panels that bend, measure GPU per client. Then one critic, then PHASE 6 END whatever the score (leftovers go to Phase 9).

## 2026-12-08 15:32 Phase 3 feel pass done (critic on the minigame sheet still to come)
- A, forge cue (Drew's request): the filling STRIKE dial is gone from forge. Each strike spot has a marker on the blade; a big ring shrinks onto it over the last 2 beats; perfect = flash + snap, miss = loose dull ring; later spots show faintly. Scoring unchanged. Orchestrator looked at `shots/p3-forge.png`: reads well on hot steel.
- B: the visible hammer hit, the sparks and the sound now land together on the beat.
- C, fuller: tool 1.5x bigger, groove shows as a darker channel on hot steel (small change in `src/workpiece/material.js`), arm lower, gentler at low skill (playtest seed 0.29 at skill 0.4, average of 60 seeds about 0.52; 0.94 at skill 0.9).
- D, hilt: leather, wood, brass, steel use the real texture sets; the wrap is a rounded cord with dark seams. E, enchant: bench glow in the element color with moving light, no runtime lights. F, polish: camera backs off by blade length (longsword framing untested in the dev shot).
- G, mouse: rune drawing and wrap circle were already round; the 1.78x stretch was in the hilt part picker (fixed). Left: grind and temper still read vertical mouse movement 1.78x stronger (given to the next helper).
- Playtests: 0.9 Masterwork 0.928 (min fps 57); 0.4 Common 0.432 (57); longsword 0.8 Superior 0.654 (58). 0 errors.
- Next in this slot: Phase 5 part B (reveal moment + test-cut effects).

## 2026-12-08 15:45 Phase 6 fix round result: 6/10 (helper's own score), and a plan change
- Done: client further back, smooth normals, surface bump per material class, shader key/rim light, blinks and eye glint, cloth panels with 12 segments, staff and helm fixes. GPU per client 0.31 ms at 2560x1440 (target under 0.5). Playtest 0.9: Masterwork 0.92, min fps 57, 0 errors.
- Orchestrator looked at the new `shots/p6-counter.png`: still reads as a toy. Cause is structure, not polish: the chibi head is a third of the body and fills a third of the frame; hair reads as a helmet; a checkerboard pattern shows on the tunic.
- DECISION (changes the "one fix round only" plan from the last entry): one more SHORT step, because clients are on screen in every order and the brief says "people must look great". Scope is structural and cheap (bone scales and staging, no new art): adults 5.5 to 6 heads tall, client seen from the hips up and backlit by the door, hoods/helms/hats up for most clients, tunic pattern fix. Max 5 screenshot loops. After it: one critic, PHASE 6 END whatever the score. A code-made realistic head was considered and rejected (high cost, high risk of an uncanny face).

## 2026-12-08 18:22 Usage pause 4 + Drew's play notes (round 3)
- The 5-hour usage limit stopped both helpers (Phase 5 part B, clients step 2) at about 16:05. Reset at 18:20. Idle time about 2 h 15 min. Both resumed with SendMessage.
- Drew played the game. His words: "the game is in a GREAT spot", "music, sound effects, etc. are all pretty great". His notes:
  1. Characters look "a little derpy" and do not match the portraits. Not the end of the world, but better would be great. (In work: clients step 2; added: open eyes at rest, regenerate portraits that mismatch the 3D figure.)
  2. Minigames are really good, but hard to understand the first time. He wants to be SHOWN: a tutorial that plays the game for you, stops where you must act, and has you do the input. THIS REPLACES his earlier note ("first-try unclarity is fine"). Also at the anvil: the piece moves forward and back, and it is hard to know where the hammer will land: show a line to the landing point.
  3. Highlight the place to go next (example: "go to the anvil" highlights the anvil).
  4. UI overlaps: the next-step hint covers the client's dialogue box; the order tracker (top right) covered minigame text in one game.
  5. Flicker between the floor stones when the camera moves. A black flickering box showed a few times in one or two minigames (rare).
  6. Walls: big mortar gaps, worst around the door arch. He likes the solid stones around the fireplace and wants the same natural, solid look on all inside stone walls. He likes the wood.
- Plan (max 2 helpers at once): when the clients helper ends -> GUIDANCE helper (notes 2, 3, 4: guided first-time lessons, hammer landing line, next-station highlight, UI layout rules). When the Phase 5B helper ends -> ROOM helper (notes 5, 6: wall stones packed like the fireplace, arch fitted, floor joint flicker, black box hunt). Then Phase 7.

## 2026-12-08 18:39 Phase 5 part B done (reveal + test cut); critic still to come
- Reveal (`src/weapons/reveal.js`): room dims by intensity, weapon rises and turns over the anvil, runes light one by one on the beat, element effect builds, light burst + ring of motes when the grade lands, stinger, stamp, generated name banner ("Winterbite Longsword"), counting stats. Masterwork gets a bigger show; flawed work a muted one. Skippable after 0.9 s. `?shot=reveal` options: grade, element, weapon, t.
- Test cut (`src/weapons/impact.js`, `dummyfx.js`, `vfx.js`, one pooled draw call): frost shards that stick + mist + creeping frost; fire slash + embers + char + smoke; lightning bolt + flash + crawling arcs; plain = chips and straw. Hit-stop, camera kick, slash trail, damage number, "Frost Strike" label, lasting cut mark, WEAK CUT for poor work.
- Steel: cooler specular, cool edge highlight, blades read silver. Axe beard hooks more. NOT solved: runes do not show on the axe cheek.
- Mouse: grind and temper now treat vertical and horizontal movement the same.
- Black flickering box (Drew's note 5): likely cause found and fixed: 30 shader lines used `pow(x, 2.0)` on values that can be negative (NaN pixels, spread by bloom).
- Playtests: 0.9 Masterwork 0.916 (min fps 55); longsword 0.8 Superior 0.651 (57). 0 errors. GPU whole frame at 2560x1440 Ultra: 5.8 ms reveal peak, 4.2 ms yard impact.
- Helper's own scores: reveal 7/10 (target 8), yard 6.5/10. Orchestrator looked at `shots/p5b-reveal.png`: UI is premium; the room behind is not dark enough (washed, hazy), the blade is a little soft, a faint ring halo looks wrong. One small tweak goes to the room helper (darker background in the reveal, no halo); the rest to the Phase 9 look list (fire embers read as spikes, client hides part of the impact, axe runes).
- Started: ROOM helper for Drew's notes 5 and 6 (solid walls, door arch, floor flicker, NaN guard). Drew's screenshot (game part only) saved as `docs/feedback/20261208-drew-walls-door.jpg`.

## 2026-12-08 18:44 Clients step 2 done (structure); critic still to come
- Proportions: adults about 5.6 heads tall (head scale about 0.37 of the pack's, legs x2, a short neck, hands 0.75). Client stands 0.6 m behind the counter, head about 1/7 of the frame height, backlit by the door with a warm key. Hoods, caps and hats up for most clients; 4 bare heads with hair shapes. Eyes open at rest. Tunic checkerboard and bright edge strips fixed.
- Portraits redone to match the 3D figure: Bram, Marta, Osric (ChatGPT; CREDITS updated).
- Playtest 0.9: Masterwork 0.917, min fps 57, 0 errors.
- Helper's own score: 6.5/10 (target 7). Orchestrator looked at `shots/p6-counter.png`: reads as a stylized adult now, no longer a toy head filling the frame. Left for the Phase 9 look list: boxy torsos and plain faces, a stray bright glint near the shoulder in the counter shot.
- Started: GUIDANCE helper for Drew's notes 2, 3, 4 (guided first-time lessons, hammer landing line, next-target highlight, UI layout zones + overlap check in the playtest, sizes 1190x880 / 1920x1080 / 2560x1440).

## 2026-12-08 19:21 ROOM helper done (Drew's notes 5 and 6)
- Walls: all inside stone walls are now tight coursed rubble (12 mm joints, flat chipped faces, through-stones and fillers), stones cut to fit the door arch, quoins, window, niche and forge; mortar is a sandy colour, not a black void. About 990 wall stones, 67k triangles. Orchestrator looked at `shots/room2-door.png` beside `docs/feedback/20261208-drew-walls-door.jpg`: solid wall, the arch is fitted, clear gain.
- Floor flicker: CAUSE FOUND = the outdoor snow ground lay under the room at the exact height of the floor grout (z-fighting in every joint). Snow sunk under the room. Flicker fell from 15% of joint pixels to 1.1%.
- Black box: 21 more `pow` calls guarded, 6 bump-normal helpers (zero-vector normalize), 1 divide-by-zero in the haze; plus a safety net in `core/post.js` before bloom (NaN/Inf pixel -> black, HDR capped at 96). Two `pow` lines in `src/characters/material.js` not touched (base cannot be negative).
- Reveal: room lights drop about 1.75 stops, ring halo removed, key/rim light reach only the weapon.
- GPU at 2560x1440 Ultra: door 7.6 ms, workshop 9.21, anvil 9.25 (limit was 9.0; cause not confirmed, maybe the other helper or the local AI model sharing the GPU). To re-measure in Phase 9 with nothing else running (target under 8.5).
- Load-to-ready 5.7 to 6.3 s (one 7.67 s reading). Playtest 0.9: Masterwork, min fps 57, 0 errors (second run; first run met the guidance helper's work in progress).
- New tool option: `tools/shot.mjs --then "<js>" <out.png>` (several frames from one page). New dev shot `?shot=door`.
- Timelapse: 20261208-1921-phase6-workshop/anvil (state at the close of Phases 3, 5 and 6, which end together), 20261208-1415-phase5-anvil (from the Phase 5A run).
- Started: one critic agent for three judgements (counter vs 2-order, reveal vs 4-reveal, the ten crafting views).

## 2026-12-08 19:29 Critic at the close of Phases 3, 5, 6 + PHASE 3 END, PHASE 5 END, PHASE 6 END (none reached its look target)
One fresh strict critic, fixed prompt, pictures only.
- Counter (`shots/critic/p6-final-counter.png` vs `2-order.png`): 5/10 (target 7). Lighting 6, color 5, materials 5, detail 4, composition 5, UI 8. Fixes: (1) client body reads as blocks: tube arms, stump hands, hot white spot on the shoulder, needs folds, trim, a cloak or fur layer; (2) the frame is empty: bare wall, near-empty counter, nothing of the smithy, no lit village windows in the door; (3) one copper-orange cast: wood, stone, skin and cloth blend; cool rim from the door, warm only near lantern and forge.
- Reveal (`shots/room2-reveal.png` vs `4-reveal.png`): 6/10 (target 8). Lighting 6, color 5, materials 4, detail 5, composition 6, UI 8. Fixes: (1) the blade reads as a round chrome tube: needs a flat cross-section, crisp bevels, a fuller, edge light, brushed steel; crossguard is a bent bar; (2) big soft orbs and haze swamp the sword, runes are blurred blobs: fewer, smaller particles, sharp narrow rune cuts; (3) all warm orange, the frost sword has nothing to contrast with.
- Ten crafting views (`shots/p3-sheet.jpg`): 5/10. Lighting 6, color 4, materials 5, detail 5, composition 5, UI 7. Per view: heat 6, forge 6, fuller 6, normalize 5, grind 5, harden 5, temper 4, enchant 4, polish 5, hilt 5. Fixes: (1) one flat copper grade everywhere; (2) no sparks in the strike views and hot steel is a flat orange slab; (3) temper, enchant, hilt zoom into one surface and lose the smithy.
- UI scores 7 to 8 everywhere. The same three faults repeat in all judgements: one copper cast, the blade/hot steel look, thin staging.
- PHASE 3 ENDS HERE (feel: Drew says it feels very good; look 5/10). PHASE 5 ENDS HERE (4 weapons, reveal, test cut work; reveal 6/10, target 8, not passed). PHASE 6 ENDS HERE (12 clients work; counter 5/10, target 7, not passed). Closed by the usage rule; no more blind rounds per phase.
- DECISION: the look pass planned for Phase 9 is split in two and part A starts NOW in the free slot, because the three repeated faults are global and lift every frame at once: (A) color separation without making the room darker (Drew's rule), hot steel look, finished blade shape and steel, reveal effects, sparks in the strike shots. (B, in Phase 9) client body, counter and yard staging, temper/enchant/hilt framing, plus the old list. One critic at the very end, not after part A.

## 2026-12-08 19:56 GUIDANCE helper done (Drew's notes 2, 3, 4)
- Lessons (`src/minigames/kit/lesson.js`): first time at each step the game plays a copy of the step and freezes each time the player must act; prompt with an animated mouse/key picture next to the target; waits for the player's own input; "Good!"; ends with "Your turn". Workpiece and gold are put back after. Skip: hold Tab or Esc. Settings: "Lessons" switch + "Show lessons again". Stops per step: 1 normalize, test cut; 2 material, fuller, temper, enchant; 3 heat, forge, grind, polish; 4 harden, hilt.
- Hammer landing line (`kit/landing.js`): thin line from the hammer face to a small diamond on the blade at the exact strike point; gold when inside the target.
- Next-target highlight (`src/world/fx/guide.js`): pulsing glow, brass diamond above, floor ring, screen-edge arrow. GPU cost within noise.
- UI layout rules (`src/ui/layout.js`): priorities, tracker shrinks to a pill in minigames, hint moves above the dialogue, toasts queue. `__hs.ui.overlaps()` + the playtest fails on any overlap. The check found and fixed 8 overlaps.
- Playtests: 0.9 at 2560x1440 Masterwork (min fps 57, 0 overlaps); 0.4 at 1190x880 Common (57, 0); `--lessons` at 1190x880 ok with 29 lesson stops (57, 0); 0.9 at 1190x880 ok (58, 0). 0 errors.
- Not solved: in the harden lesson the "oil or water" prompt shows centred. No human has played the lessons yet.
- Orchestrator looked at `shots/guide-lesson-forge.png` (1190x880): the prompt is clear, but it lies over the hot blade it talks about. Small fix given to the next UI helper (prompt beside the workpiece, never on it).
- Started: Phase 7 progression.

## 2026-12-08 20:14 LOOK pass part A done (color, hot steel, blade, reveal)
- Color cast, CAUSE FOUND: the grade cut blue to 0.62-0.72 on every pixel, and the ambient and wide fills were saturated orange. Global tint removed (gentle split tone left), ambient near-neutral, fire fills paler, stone and mortar less red. Workshop numbers before -> after: saturation p10/50/90 .57/.65/.80 -> .30/.49/.66; hue spread 11.8 -> 26 degrees; cool share 1.0% -> 12.7%; shadow saturation .73 -> .39; brightness p50 .159 -> .165, p25 .083 -> .095 (not darker by percentiles; mean 85 -> 81, corners a little darker). Overall saturation 0.49 vs reference 0.61 (a bit grey).
- Sparks: they never showed in any dev shot because two boot clean-ups wiped them; fixed (`sparks.setProtect`). Hot steel: yellow-white core to dull red ends, dark scale, shimmer.
- Finished blade: thin flat section, crisp bevel line, cut fuller, brushed steel, bright edge line; shaped guards and eight-sided pommels (`src/weapons/hiltparts.js`); runes are narrow cuts with a tight glow.
- Reveal: far fewer and smaller particles, element-tinted key light, room desaturated while dimmed (cool share 3.5% -> 33.6%, reference 26.7%).
- GPU alone at 2560x1440 Ultra: workshop 5.53 ms, anvil 5.52, reveal 5.55 (the 9.2 ms reading earlier was a busy machine).
- Playtests: 0.9 Masterwork; axe 0.8 Superior; 0 errors, min fps 50+.
- Helper's own scores: workshop 6, anvil 7, reveal 7. Orchestrator looked at `shots/lookA-ba-workshop.jpg` and `shots/lookA-reveal.png`: clear gain: stone, wood and fire now separate, shadows are cool, the reveal sword pops and the runes are crisp. Risk to watch: Drew may find the corners a little dark (his earlier note); ask him.
- Left for part B: reveal blade reads as a wide plank with a blue band in the fuller, guard small and dark; weapon table blades too white; anvil body and near floor peach.
- Started in the free slot: LOOK pass part B (client body, counter dressing, yard camera, temper/enchant/hilt framing, weapon leftovers). Phase 8 waits for Phase 7 (it needs the save slots and upgrades).

## 2026-12-08 23:22 Usage pause 5
- The 5-hour usage limit stopped both helpers (Phase 7 progression, look pass B) at about 21:30. Reset at 23:20. Idle time about 1 h 50 min. Both resumed with SendMessage. Look pass B was told to finish items 1 to 4 only and list 5 and 6 as skipped if not started.

## 2026-12-09 00:00 Phase 7 done + PHASE 7 END (progression): exit test PASSED
- Night loop: 2, 2, 3, 3, 3, then 4, then 5 clients per night; summary card; shop ("The Smith's Ledger": Upgrades, Materials, Ledger); "Begin night N". `shop:open/close`, `tier:up`, `rush:level` now fire.
- Tiers unlock at 0/16/55/130 stars and pay x1/1.5/2.1/2.8. Grade pay: Crude 0.5, Common 1, Fine 1.4, Superior 1.9, Masterwork 2.6, Legendary 3.5. Wish met = +35% tip. Late = x0.85 or x0.7 and one star less.
- 10 upgrades with 2 to 3 levels, wired into the step tuning; most show as new props. Apprentice "Tam" heats on Q (no 3D figure; shown as prompt, toast and moving bellows).
- Rush: 2 orders open from night 3, 3 from night 7; three counter spots; patience drains 65% slower once greeted; no game over. Keys 1-3 switch orders. A blade left in the forge keeps heating.
- Mastered steps: after 3 scores of 0.75+, the step runs about 40% shorter ("Practised"); or the apprentice does it at a 72% cap.
- Saves: autosave after each order and night; 3 named slots with a slot screen; save version 3 with migration.
- Balance (`tools/balance.mjs`), skill 0.4 / 0.55 / 0.7 / 0.85: tiers at nights 5,10,14 / 3,7,11 / 2,5,9 / 2,5,9; all upgrades by night 22 / 16 / 14 / 12; play time to own everything about 7 h / 4.9 h / 4.6 h / 3.9 h (brief asks for 2 h or more). Grades: 0.4 Crude/Common, 0.6 mostly Fine, 0.8 Superior, 0.9 63% Masterwork, 0.95 21% Legendary.
- Tuning notes closed: longsword temper 0.79 and harden 0.72 at skill 0.8; dagger hilt 0.47 at skill 0.4; fuller 0.54 to 0.61 at 0.4.
- EXIT TEST: bot plays 3 nights (skill 0.6, 31 min): night 1 gold 307, 6 stars; night 2 gold 243 after 4 purchases, 12 stars; night 3 gold 358, 21 stars, tier adventurer (tier-up fired), two orders at once, save + load worked. 0 console errors, 0 overlaps, min fps 57. Single order at 0.4 still passes.
- Open (given to Phase 8): apprentice steps do not show on the reveal model; shop icons are stand-ins. Unsure: second and third queue spots only eyeballed.
- Orchestrator looked at `shots/p7-shop.png`: premium look; icons mismatched (bellows = flame, chisels = fist).
- PHASE 7 ENDS HERE. Started: Phase 8 showcase tools.

## 2026-12-09 00:12 LOOK pass part B: items 1 to 4 done; one short last step started
- Client body: slimmer arms with elbow and wrist, code-made gloves with fingers (gauntlets for knights), hands rest on the counter, thick wool mantle with folds for every client, some with cloak, fur trim or hood; thick belts with buckles; matte cloth.
- The white "star" in several shots was a warm-up spark flash 0.6 m in front of the camera that never faded in shots; fixed in `sparks.clear()`.
- Counter dressing (`world/props/client-corner.js`, exists in play too): notice board, jar shelf, tool rail, horseshoes, cloak on a peg, coin pouch, cloth, brass scale, candle, snow drift, three cottages with lit windows. No lights added.
- Yard: side camera across the swing. Crafting views: temper, enchant, hilt use lower three-quarter cameras that keep the room in frame; coal bed has dark crusts and glowing cracks.
- GPU (ms): counter 5.08, yard 5.32, temper 6.35, enchant 5.11, hilt 4.87, reveal 5.64. Client about 0.4 ms.
- Playtests: 0.9 ok (min fps 57, 0 errors, 0 overlaps); `--lessons` ok (29 stops).
- Skipped by the helper: blade taper, fuller colour, guard size, axe runes (item 5), all of item 6 (glove, tongs, bellows, peach anvil), enchant bench surface, polish view not checked. No portraits redone.
- Helper's own scores: counter 6, yard 5.5, reveal 6.
- Orchestrator looked at `shots/lookB-ba-counter.jpg`: the scene is richer and the client leans on the counter in a cloak (good), BUT the client's face is now too dark and the door no longer shows the snowy street. Drew's rule is "not too dark". One short last step given to the same helper: face light, scale out of the way, street through the door, blade taper + guard size + axe runes, yard label position.

## 2026-12-09 00:21 LOOK pass part B closed
- Last step: client face brighter at the counter (key 0.95 -> 1.35, fill 0.22 -> 0.45), scale moved aside, cottages pushed back so snow and sky show in the door; sword and dagger blades taper to a real point and thin toward the tip, narrower neutral fuller, guard x1.55 and pommel x1.3; FROST STRIKE label moved clear of the swing.
- Not done: a blue band in the flat of the reveal longsword (cause not traced; on a frost sword it reads as frost), guard still dark, runes on the axe cheek, all of old item 6 (left glove, tongs, bellows, peach anvil).
- Playtest 0.9: ok, min fps 58, 0 errors, 0 overlaps. Counter GPU 4.98 ms.
- Helper's own scores: counter 6.5, reveal 6.5. Orchestrator looked at `shots/lookB-counter.png` and `shots/lookB-reveal.png`: the counter frame now reads as a real scene with a person you can see; the sword has a point and a guard. Look work stops here (usage rule). The final critic round runs in Phase 9.

## 2026-12-09 01:30 Phase 8 done + PHASE 8 END (showcase tools, menus, credits): all keys and shots work
- Dev menu (F2): tier, night, gold, unlock all / reset, start any order, jump to a step, reveal, test cut, time of night and snow, lessons, bot skill + autoplay, quality. Dev sessions never save.
- Showcase slot (Load -> Showcase): rebuilt fresh each time, never written to slots 1-3: night 9, 25,000 gold, nobles and knights, all upgrades and materials, rack + showcase table with 8 masterwork and legendary pieces, a rush of 3 rich orders.
- Keys: H hides UI, P photo mode (WASD, mouse, Q/E, wheel = field of view, Shift, [ ] = speed 1 / 0.5 / 0.25 / 0.1 / pause), F fps counter (only outside stations: F is also the second action in stations), F2 dev menu. All on the pause menu's Controls page.
- Menus: title screen over the live workshop (Continue, New Game, Load, Settings, Smith's Notes, Credits), pause menu, loading screen with tips. Smith's Notes: 12 step pages (unlock one per step) + a grades page. Credits screen is built from `CREDITS.md` at build time + "Built by Claude (Anthropic) from a brief by Drew".
- Small fixes: lesson prompt beside the blade; harden choice panel shows first; 8 new shop icons (2 ChatGPT sheets, in CREDITS.md); apprentice steps show on the reveal model; close payments merge into one gold float.
- Playtests: 0.9 Superior (min fps 57); `--lessons` 29 stops (57); `--nights 3` save/load ok (57); `--showcase` every step passed (51). 0 errors, 0 overlaps.
- Open (given to Phase 9): slow motion does not slow a running minigame; F as fps counter does not work inside stations (the brief says F toggles the fps counter).
- Orchestrator looked at `shots/p8-title.png`: premium.
- PHASE 8 ENDS HERE. Started: Phase 9 (final checks helper + one critic round).

## 2026-12-09 01:33 FINAL CRITIC ROUND (Phase 9): no look target reached
One fresh strict critic, fixed prompt, pictures only. Frames in `shots/critic/final-*.png`.
- Workshop vs `13-workshop.png`: 6/10 (target 7). Lighting 6, color 5, materials 5, detail 6, composition 6, UI 8. Fixes: floor cobbles huge, evenly lit, plastic sheen; wall bricks pastel pink/green/blue like toy blocks; anvil small and lonely, nobody working, empty floor.
- Anvil vs `1-anvil.png`: 6/10 (target 7). Lighting 6, color 5, materials 4, detail 6, composition 6, UI 8. Fixes: hot blade is a flat orange plank with black spots; anvil reads as brown wood or clay; gloves lumpy, hammer head a flat grey box.
- Counter vs `2-order.png`: 5/10 (target 7). Lighting 5, color 5, materials 4, detail 5, composition 5, UI 8. Fixes: the client reads as placeholder primitives (cone nose, slab cape, blob hands); pastel bricks and flat papers; lantern glass flat with no glow.
- Reveal vs `4-reveal.png`: 5/10 (target 8). Lighting 5, color 5, materials 4, detail 4, composition 6, UI 7. Fixes: blade a smooth wedge with a smeared blue stripe, guard a plain brown slab; muddy grey-brown grade with soft focus; anvil under the sword a flat grey box.
- Score history: workshop 4, 5, 6, 6, 6, 6, now 6. Anvil 5, 6, 6, 7, 6, 6, now 6. Counter 5, now 5. Reveal 6, now 5 (single critic noise is about plus or minus 1). UI holds 7 to 8.
- Honest reading: the game plays well and the UI is premium, but the 3D look sits at "good tech demo to decent indie" (5 to 6), not the 7 to 8 the brief asks for. Three look passes moved the frames in ways the orchestrator and Drew could see (walls, color cast, clients, blades), yet not the critic's score.
- DECISION: one LAST lean tune (parameters and materials only, max 6 screenshot loops): wall stone color (the "pastel" hue spread is new since the last two passes and is cheap to fix), floor sheen, anvil iron, hot steel scale, lantern glow, reveal contrast and guard. No critic after it (no more rounds; usage rule). Anything deeper (new character heads, hands, a smith figure in the workshop frame) is a decision for Drew because it costs a lot of his weekly usage: listed in FINAL-REPORT.md.

## 2026-12-09 04:22 Usage pause 6
- The 5-hour usage limit stopped both helpers (Phase 9 final checks, final material tune) at about 02:45. Reset at 04:20. Idle time about 1 h 35 min. Both resumed with SendMessage.

## 2026-12-09 04:22 Final material tune done (not re-scored by a critic)
- Walls: one warm-grey stone family, stones differ in value not hue (layout unchanged), rougher faces, grime at the floor line, soot above the wall lanterns. The pastel blocks are gone.
- Floor: matte tops with small worn glossy patches, soot around the anvil, darker with distance from the forge (partial: front cobbles still read big and warm).
- Anvil: neutral iron, scale patches, bright worn face and edges (partial: still smooth). Hot steel: finer, sparser flakes on the cooler parts, hotter core, glow rim.
- Lanterns: wall lanterns have a hot core (lights 9 -> 11); the counter lantern is a flat brighter amber (a gradient map failed on its UVs).
- Reveal: the blue stripe CAUSE = the dark blade flat was pushed blue by the grade; blade now reads silver; contrast x1.22 during the reveal only; guard and pommel read as bright hammered silver.
- Brightness: workshop p25/p50 0.095/0.165 -> 0.096/0.168 (not darker). GPU read 9.24 ms at 2560x1440 while another helper was running (the final checks helper measures alone).
- Playtest 0.9: Superior 0.912, min fps 60, 0 errors, 0 overlaps.
- Helper's own scores: workshop 7, anvil 6.5, counter 6, reveal 7. Orchestrator looked at `shots/tune-ba-workshop.jpg`: walls are one stone family now, the floor shine is gone, the room is as bright as before.
- LOOK WORK ENDS HERE.

## 2026-12-09 04:28 Phase 9 done + PHASE 9 END + BUILD END. STATUS: DONE
- Bugs fixed: slow motion ([ and ]) now slows or pauses the whole game, a running minigame included (beat clock measured at 1.01x, 0.25x, 0x); F toggles the fps counter everywhere, the second action moved to RMB / R; the audio engine is now built during loading (the first click caused one 50 to 76 ms frame).
- Performance alone, 2560x1440 Ultra, uncapped (GPU ms / fps): workshop 5.58 / 179, anvil 5.53 / 181, counter 5.03 / 201, yard 5.31 / 188, reveal 5.65 / 182, rush with 3 clients 4.90 / 202, showcase 4.61 / 220. Load 5.9 to 6.4 s. Dynamic resolution never triggered. Low, Medium, High render with 0 errors.
- Full bot run, 0 errors and 0 overlaps in every run: 0.9 Superior (min fps 60, worst frame 17 ms); 0.4 Common (57); lessons, 29 stops (57); 3 nights with save/load and rush (59); showcase, 24 checks (55; one 100 ms frame on a dev menu click); dagger, longsword, axe, spear at 0.8 all Superior (57, 58, 57, 57); 1190x880 (57).
- Firefox: the stock headless Firefox cannot create WebGL on this PC, so no frame could be tested. Code review found no Chromium-only feature without a fallback. A browser without WebGL2 now gets a plain message. REAL PLAY IN FIREFOX IS UNTESTED by the build (Drew's own play sessions may have been in Firefox: to confirm with him).
- Hard-rule audit passed: no .git, all npm packages credited, no outside fonts, audio, models or URLs, credits screen built from CREDITS.md. One gap fixed (cobble_floor and block_wall textures were missing from CREDITS.md).
- Left open: one 41 ms shader compile when a new client arrives at night 2; Showcase slot load about 67 ms; dev menu "start order" about 170 ms; Medium and High look flatter than Ultra.
- Lesson for the tools: `tools/dev.sh stop` while another helper is shooting can leave the browser lock held (cost about 15 minutes once).
- Timelapse: 15 frames (phases 0, 1, 2, 4, 5, 6, 8, 9; phases 3, 5, 6 ended together and share frames; phase 7 changed no visuals).
- `FINAL-REPORT.md` and `README.md` written by the final checks helper; the orchestrator read the time line, the critic section, the Firefox, assets and weak-points sections and checked them against this log.
- Time: build start 2026-12-07 21:06, build end 2026-12-09 04:28. About 31.5 h wall-clock, about 14.5 h idle in six usage pauses, about 17 h worked.
- Honest end state: the game is complete and plays well (Drew: "the game is in a GREAT spot"); UI 7 to 8; the 3D look ended at 5 to 6 from a strict critic against targets of 7 and 8, with one last material tune not re-scored.
- PHASE 9 ENDS HERE.
